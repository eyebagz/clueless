document.getElementById('feedback').onsubmit=e=>{
  e.preventDefault();const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([[...e.target.elements].slice(0,2).map(v=>v.value).join('\n\n')],{type:'text/plain'}));
  a.download='clueless-message.txt';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
};
