import test from 'node:test';
import assert from 'node:assert/strict';
import {csvString,parseCsv,normalizeRows} from '../lib/transfer.js';
test('CSV preserva separadores, aspas e quebras de linha',()=>{
 const rows=[{name:'Joana; Lima',notes:'A "B"\nC'}];
 assert.deepEqual(parseCsv(csvString(rows,['name','notes'])),rows);
});
test('CSV reconhece vírgula e cabeçalhos com BOM',()=>assert.deepEqual(parseCsv('\uFEFFname,email\r\nAna,ana@example.invalid'),[{name:'Ana',email:'ana@example.invalid'}]));
test('protege células de fórmulas',()=>assert.equal(parseCsv(csvString([{name:'=SUM(A1:A2)'}],['name']))[0].name,"'=SUM(A1:A2)"));
test('valida tipo e cabeçalhos',()=>{
 const f=[['name','Nome','text',true],['status','Status','select',['novo']]];
 assert.deepEqual(normalizeRows([{name:' Ana ',status:'novo',id:'abc'}],f),[{name:'Ana',status:'novo'}]);
 assert.throws(()=>normalizeRows([{name:'Ana',status:'desconhecido'}],f),/valor inválido/);
 assert.throws(()=>normalizeRows([{name:'Ana',role:'admin'}],f),/Coluna desconhecida/);
 assert.throws(()=>normalizeRows([{status:'novo'}],f),/obrigatório/);
});
test('recusa importações acima de 200 linhas',()=>assert.throws(()=>normalizeRows(Array(201).fill({name:'Ana'}),[['name','Nome','text',true]]),/200/));
