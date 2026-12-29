import test from 'node:test';
import assert from 'node:assert/strict';
import {fetchAllRecords,RECORD_PAGE_SIZE} from '../lib/records.js';
test('carrega carteira com mais de 300 registros sem perder páginas',async()=>{
 const rows=Array.from({length:2338},(_,i)=>({id:String(i)}));const calls=[];
 const result=await fetchAllRecords('processes',async(entity,offset,limit)=>{calls.push(offset);assert.equal(entity,'processes');return {rows:rows.slice(offset,offset+limit),total:rows.length,offset,limit}});
 assert.deepEqual(result,rows);assert.equal(calls.length,Math.ceil(rows.length/RECORD_PAGE_SIZE));
});
test('detecta paginação incompleta ou duplicada em vez de truncar dados',async()=>{
 await assert.rejects(fetchAllRecords('clients',async(entity,offset,limit)=>({rows:[{id:'1'}],total:301,offset,limit})),/carteira mudou/);
});
