function icon(key){
 const paths={
  today:'M4 5h16v15H4z M8 3v4m8-4v4M4 10h16',
  group:'M3 7V5h6l2 2h10v12H3z',test:'M8 5H5v16h14V5h-3 M9 3h6v4H9z M8 14l3 3 5-6',
  dev:'m8 7-5 5 5 5m8-10 5 5-5 5m-3-13-2 16',
  roles:'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0M4 21v-2a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v2',
  settings:'M4 6h9m4 0h3M4 12h2m5 0h9M4 18h11m4 0h1 M13 4v4M8 10v4m9 2v4',
  exit:'M10 4H4v16h6m2-4 5-4-5-4m-5 4h13',work:'M4 6h16v13H4z M8 6V4h8v2',
  vehicle:'M4 12l2-5h12l2 5v6H4z M4 12h16m-14 6v2m12-2v2',
  cloud:'M6 18a4 4 0 0 1-.5-8 6 6 0 0 1 11.6-1 4.5 4.5 0 0 1 0 9z',
  scene:'m12 3 9 5-9 5-9-5z M3 12l9 5 9-5m-18 4 9 5 9-5',
  file:'M5 3h10l4 4v14H5z M14 3v5h5 M8 12h8m-8 4h6',down:'m7 10 5 5 5-5',
  inbox:'M3 15l4-9h10l4 9v4H3z M3 15h5l2 2h4l2-2h5'
 };
 return '<svg class="ui-icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="'+(paths[key]||paths.work)+'"/></svg>';
}
function navEntry(title,action,id,css,key,tail=''){
 return '<button class="nav '+css+'" data-act="'+esc(action)+'" data-id="'+esc(id)+'">'+icon(key)+'<span>'+esc(title)+'</span>'+tail+'</button>';
}
