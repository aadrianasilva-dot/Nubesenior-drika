import test from 'node:test';
import assert from 'node:assert/strict';
import {parseIndicatorCsv,indicatorCsv,parseIndicators,dateRangeFromName,periodIsValid} from '../lib/indicators.js';
test('CSV do dashboard preserva zero, branco, acentos e porcentagens',()=>{
 const m=parseIndicatorCsv('\uFEFF"indicador";"valor"\r\n"Carteira de clientes";"8"\r\n"Tarefas em aberto";"0"\r\n"Taxa de conclusão (tarefas criadas no período)";""');
 assert.deepEqual(m,{clients_total:8,tasks_open:0,completion_rate:null});
 assert.deepEqual(parseIndicatorCsv(indicatorCsv(m)),m);
 assert.equal(parseIndicators([{indicador:'Taxa de conclusão (tarefas criadas no período)',valor:'37,5%'}]).completion_rate,37.5);
});
test('identifica período no nome e valida datas reais',()=>{
 assert.deepEqual(dateRangeFromName('indicadores-2026-12-01-2026-12-28.csv'),{from:'2026-12-01',to:'2026-12-28'});
 assert.deepEqual(dateRangeFromName('dados.csv'),{from:'',to:''});
 assert.equal(periodIsValid('2026-02-30','2026-03-01'),false);
});
test('rejeita valores inválidos e duplicados',()=>{
 assert.throws(()=>parseIndicators([{indicador:'Carteira de clientes',valor:'-1'}]),/inteiro/);
 assert.throws(()=>parseIndicators([{indicador:'Taxa de conclusão (tarefas criadas no período)',valor:'101%'}]),/0 a 100/);
 assert.throws(()=>parseIndicators([{indicador:'Tarefas em aberto',valor:'1'},{indicador:'TAREFAS EM ABERTO',valor:'2'}]),/repetido/);
 assert.throws(()=>parseIndicators([{indicador:'Outro',valor:'1'}]),/desconhecido/);
});
