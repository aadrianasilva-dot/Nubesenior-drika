export const RECORD_PAGE_SIZE=300;
// Retrieve successive bounded pages; stable identifier ordering prevents ties in timestamps.
export async function fetchAllRecords(entity,fetchPage){
 const first=await fetchPage(entity,0,RECORD_PAGE_SIZE);
 function check(p,offset){
  if(!p||!Array.isArray(p.rows)||!Number.isSafeInteger(p.total)||p.total<0||p.offset!==offset||p.limit!==RECORD_PAGE_SIZE)throw Error('Resposta de listagem inválida.');
 }
 check(first,0);
 const result=[...first.rows];
 for(let offset=RECORD_PAGE_SIZE;offset<first.total;){
  const offsets=[];
  for(;offset<first.total&&offsets.length<4;offset+=RECORD_PAGE_SIZE)offsets.push(offset);
  const pages=await Promise.all(offsets.map(x=>fetchPage(entity,x,RECORD_PAGE_SIZE)));
  for(let i=0;i<pages.length;i++){check(pages[i],offsets[i]);result.push(...pages[i].rows)}
 }
 const unique=Array.from(new Map(result.map(x=>[x.id,x])).values());
 if(unique.length!==first.total)throw Error('A carteira mudou durante a leitura. Clique em Atualizar.');
 return unique;
}
