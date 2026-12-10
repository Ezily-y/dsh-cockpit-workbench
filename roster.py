"""Local roster import queue. stdin JSON transport for DSH; CLI for workspace agents."""
import argparse
import base64
import csv
import hashlib
import io
import json
import os
import sqlite3
import sys
import time
import uuid
import zipfile
from pathlib import Path

LIMIT = 8 * 1024 * 1024
def parse_file(name, data, sheet=None):
    if len(data) > LIMIT:
        raise ValueError("文件超过 8 MB，请拆分名单。")
    if name.lower().endswith(".csv"):
        try:
            content = data.decode("utf-8-sig")
        except UnicodeDecodeError:
            content = data.decode("gb18030")
        rows = list(csv.reader(io.StringIO(content)))
        tab = "CSV"
    elif name.lower().endswith(".xlsx"):
        from openpyxl import load_workbook
        with zipfile.ZipFile(io.BytesIO(data)) as archive:
            if sum(x.file_size for x in archive.infolist()) > 64 * 1024 * 1024:
                raise ValueError("工作簿过大，请另存负责人工作表。")
        book = load_workbook(io.BytesIO(data), read_only=True, data_only=True)
        try:
            names = [s.title for s in book.worksheets if s.sheet_state == "visible"]
            if not sheet and len(names) != 1:
                return {"sheets": names}
            tab = sheet or names[0]
            if tab not in names:
                raise ValueError("找不到所选工作表")
            rows = []
            for row in book[tab].values:
                if len(rows) >= 10000 or len(row) > 200:
                    raise ValueError("请拆分工作表，每次最多 10000 行、200 列。")
                rows.append(["" if v is None else str(v) for v in row])
        finally:
            book.close()
    else:
        raise ValueError("支持 .xlsx、.csv")
    if len(rows) > 10000 or any(len(r)>200 for r in rows):
        raise ValueError("请拆分名单，每次最多 10000 行、200 列。")
    return {"file": Path(name).name, "sheet": tab, "rows": rows, "digest":hashlib.sha256(data).hexdigest()}

def database():
    base = Path(os.environ.get("DSH_ROSTER_HOME", Path.home()/".dsh"/"cockpit-roster"))
    base.mkdir(parents=True, exist_ok=True)
    db = sqlite3.connect(base/"imports.sqlite", timeout=10)
    db.row_factory = sqlite3.Row
    db.executescript("""
        CREATE TABLE IF NOT EXISTS workspace(id TEXT PRIMARY KEY,title TEXT,seen INTEGER);
        CREATE TABLE IF NOT EXISTS job(id TEXT PRIMARY KEY,space TEXT,phase TEXT,payload TEXT,result TEXT);
    """)
    return db

def run(args):
    op = args["op"]
    if op in ("parse","preview"):
        if "data" in args:
            data = base64.b64decode(args["data"],validate=True)
        else:
            path=Path(args["file"])
            if path.stat().st_size > LIMIT: raise ValueError("文件超过 8 MB")
            data=path.read_bytes()
        parsed=parse_file(args["file"],data,args.get("sheet"))
        if op=="parse" or "sheets" in parsed: return parsed
        parsed["defaults"]=args.get("defaults",{})
        parsed["overrides"]=args.get("overrides",{})
    with database() as db:
        space=args.get("space","")
        if op=="spaces":
            return [dict(r) for r in db.execute("SELECT * FROM workspace WHERE seen>=? ORDER BY seen DESC",(int(time.time())-120,))]
        if op=="poll":
            db.execute("INSERT OR REPLACE INTO workspace VALUES(?,?,?)",(space,args["title"],int(time.time())))
            job=db.execute("SELECT * FROM job WHERE space=? AND phase IN ('preview','apply') ORDER BY rowid LIMIT 1",(space,)).fetchone()
            return {"job":None} if not job else {"job":dict(job)|{"payload":json.loads(job["payload"]), "result":json.loads(job["result"])}}
        if op=="preview":
            if not db.execute("SELECT 1 FROM workspace WHERE id=?",(space,)).fetchone(): raise ValueError("请选用 spaces 返回的工作台 ID")
            job=str(uuid.uuid4())
            db.execute("INSERT INTO job VALUES(?,?,'preview',?,'{}')",(job,space,json.dumps(parsed)))
            return {"id":job,"phase":"preview"}
        job=db.execute("SELECT * FROM job WHERE id=?",(args["id"],)).fetchone()
        if not job: raise ValueError("找不到导入任务")
        phase=job["phase"]
        if op=="answer":
            if job["space"]!=space or args["from"]!=phase: return {"phase":phase}
            allowed={"preview":{"ready","questions","failed"},"apply":{"done","conflict","failed"}}
            if args["phase"] not in allowed.get(phase,set()): raise ValueError("无效的导入状态")
            db.execute("UPDATE job SET phase=?,result=? WHERE id=? AND phase=?",(args["phase"],json.dumps(args["result"]),job["id"],phase))
        elif op=="confirm" and phase=="ready":
            db.execute("UPDATE job SET phase='apply' WHERE id=? AND phase='ready'",(job["id"],))
        elif op not in ("status","confirm"): raise ValueError("未知操作")
        after=db.execute("SELECT phase,result FROM job WHERE id=?",(job["id"],)).fetchone()
        return {"id":job["id"],"phase":after["phase"],"result":json.loads(after["result"])}

if __name__=="__main__":
    try:
        if len(sys.argv)==1:
            args=json.load(sys.stdin)
        else:
            parser=argparse.ArgumentParser()
            parser.add_argument("op",choices=["spaces","preview","status","confirm"])
            for key in ["space","file","sheet","id","defaults","overrides"]:
                parser.add_argument("--"+key)
            args={k:v for k,v in vars(parser.parse_args()).items() if v is not None}
            for key in ("defaults","overrides"):
                if key in args: args[key]=json.loads(args[key])
        print(json.dumps(run(args),ensure_ascii=True))
    except Exception as exc:
        print(json.dumps({"error":str(exc)},ensure_ascii=True));sys.exit(1)
