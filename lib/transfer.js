const safeCell=v=>{
 const s=String(v??'');
 // Prevent spreadsheet formula injection, including values with leading whitespace.
 return /^[\s]*[=+\-@]/.test(s) ? "'"+s : s;
};
export function csvString(rows,headers){
 const quote=v=>'"'+safeCell(v).replaceAll('"','""')+'"';
 return '\uFEFF'+[headers,...rows.map(r=>headers.map(k=>r[k]??''))].map(r=>r.map(quote).join(';')).join('\r\n');
}
export function parseCsv(raw){
 const text=raw.replace(/^\uFEFF/,''); let delim=';',inQuote=false,counts={';':0,',':0,'\t':0};
 for(let i=0;i<text.length;i++){
  const c=text[i]; if(c==='"'){if(inQuote&&text[i+1]==='"'){i++;continue}inQuote=!inQuote}
  else if(!inQuote&&(c==='\n'||c==='\r'))break;
  else if(!inQuote&&c in counts)counts[c]++;
 }
 delim=Object.entries(counts).sort((a,b)=>b[1]-a[1])[0][0];
 let rows=[],row=[],cell='';inQuote=false;
 function pushRow(){row.push(cell);if(row.some(c=>String(c).trim()))rows.push(row);row=[];cell=''}
 for(let i=0;i<text.length;i++){
  const c=text[i];
  if(c==='"'){if(inQuote&&text[i+1]==='"'){cell+='"';i++}else if(inQuote||cell===''){inQuote=!inQuote}else cell+=c}
  else if(!inQuote&&c===delim){row.push(cell);cell=''}
  else if(!inQuote&&(c==='\n'||c==='\r')){if(c==='\r'&&text[i+1]==='\n')i++;pushRow();if(rows.length>201)throw Error('Limite de 200 registros por importação.')}
  else cell+=c;
 }
 if(inQuote)throw Error('CSV inválido: aspas não fechadas.');
 if(cell||row.length)pushRow();
 if(rows.length>201)throw Error('Limite de 200 registros por importação.');
 if(!rows.length)throw Error('Arquivo vazio.');
 const headers=rows.shift().map(x=>x.trim());
 if(headers.some(x=>!x)||new Set(headers).size!==headers.length)throw Error('Os cabeçalhos precisam ser únicos e não vazios.');
 return rows.map((r,i)=>{if(r.length!==headers.length)throw Error('Linha '+(i+2)+' tem número incorreto de colunas.');return Object.fromEntries(headers.map((h,j)=>[h,r[j]]))});
}
export function normalizeRows(rows,fields){
 if(!Array.isArray(rows)||!rows.length||rows.length>200)throw Error('Informe de 1 a 200 registros.');
 const allowed=new Set(fields.map(f=>f[0])),ignore=new Set(['id','owner_id','created_at','updated_at']);
 return rows.map((row,i)=>{
  if(!row||typeof row!=='object'||Array.isArray(row))throw Error('Linha '+(i+1)+' inválida.');
  const output={};for(const [k,v] of Object.entries(row)){
   if(ignore.has(k))continue;
   if(!allowed.has(k))throw Error('Coluna desconhecida: '+k+'. Use o modelo do CRM.');
   if(v==null||v==='')continue;
   if(typeof v==='object')throw Error('Linha '+(i+1)+': valores complexos não são aceitos.');
   const f=fields.find(x=>x[0]===k);
   let value=String(v).trim();
   if(f[2]==='date'&&/^\d{2}\/\d{2}\/\d{4}$/.test(value)){const [d,m,y]=value.split('/');value=y+'-'+m+'-'+d}
   if(f[2]==='select'&&!f[3].includes(value))throw Error('Linha '+(i+1)+': valor inválido em '+f[1]+'.');
   if(f[2]==='date'&&(!/^\d{4}-\d{2}-\d{2}$/.test(value)||isNaN(Date.parse(value))))throw Error('Linha '+(i+1)+': use uma data válida.');
   if(value)output[k]=value;
  }
  for(const [k,l,t,req] of fields)if(req===true&&!output[k])throw Error('Linha '+(i+1)+': '+l+' é obrigatório.');
  return output;
 });
}
export function downloadFile(data,type,name){
 const blob=new Blob([data],{type});const url=window.URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>window.URL.revokeObjectURL(url),1000);
}
export async function workbookRows(file){
 const mod=await import('exceljs');const ExcelJS=mod.default||mod;
 const workbook=new ExcelJS.Workbook();await workbook.xlsx.load(await file.arrayBuffer());
 const sheet=workbook.worksheets[0];if(!sheet||sheet.rowCount<2)throw Error('A primeira aba deve conter cabeçalhos e registros.');
 if(sheet.rowCount>201||sheet.columnCount>40)throw Error('A planilha deve ter até 200 registros e 40 colunas.');
 const raw=r=>Array.from({length:sheet.columnCount},(_,i)=>{
  const v=r.getCell(i+1).value;
  if(v instanceof Date)return v.toISOString().slice(0,10);
  if(v===null||v===undefined)return '';
  if(typeof v==='object'){if(v.richText)return v.richText.map(x=>x.text).join('');throw Error('Remova fórmulas ou objetos da planilha antes de importar.')}
  return String(v);
 });
 const headers=raw(sheet.getRow(1)).map(s=>s.trim());
 if(headers.some(x=>!x)||new Set(headers).size!==headers.length)throw Error('Cabeçalhos únicos e não vazios são obrigatórios.');
 const rows=[];for(let i=2;i<=sheet.rowCount;i++){const cells=raw(sheet.getRow(i));if(cells.some(Boolean))rows.push(Object.fromEntries(headers.map((h,j)=>[h,cells[j]])))}
 return rows;
}
export async function exportWorkbook(headers,rows,name){
 const mod=await import('exceljs');const ExcelJS=mod.default||mod;
 const wb=new ExcelJS.Workbook();const sheet=wb.addWorksheet('Dados',{views:[{state:'frozen',ySplit:1}]});
 sheet.columns=headers.map(h=>({header:h,key:h,width:Math.min(36,Math.max(h.length+3,18))}));
 for(const r of rows)sheet.addRow(Object.fromEntries(headers.map(h=>[h,r[h]??''])));
 sheet.getRow(1).font={bold:true,color:{argb:'FFFFFFFF'}};
 sheet.getRow(1).fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF163C65'}};
 sheet.autoFilter={from:{row:1,column:1},to:{row:1,column:headers.length}};
 const buf=await wb.xlsx.writeBuffer();downloadFile(buf,'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',name+'.xlsx');
}
