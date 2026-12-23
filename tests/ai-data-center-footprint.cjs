'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const html=fs.readFileSync(path.join(__dirname,'..','ai-data-center-footprint.html'),'utf8');
const script=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].at(-1)[1];
function element(){return {value:'',valueAsNumber:0,validity:{valid:true},style:{},hidden:false,textContent:'',children:[],dataset:{},events:{},append(x){this.children.push(x)},replaceChildren(){this.children=[]},addEventListener(type,cb){this.events[type]=cb}}}
const ids={};const el=id=>ids[id]??=(element());
for(const m of html.matchAll(/<input id="([^"]+)"[^>]*value="([^"]+)"/g)){const node=el(m[1]);Object.defineProperty(node,'valueAsNumber',{get(){return Number(this.value)}});node.value=m[2]}
const doc={getElementById:el,createElement:element,querySelectorAll:()=>[]};
const ctx={document:doc,Intl,console};vm.createContext(ctx);vm.runInContext(script+'\nthis.model={compute,defaults,presets,apply,update};',ctx);
const {compute,defaults,presets,apply,update}=ctx.model;
const near=(a,b)=>assert.ok(Math.abs(a-b)<Math.max(1,Math.abs(b))*1e-10,`${a} != ${b}`);
const standard=compute(defaults);
near(standard.a.energy,569400000);near(standard.b.energy,302220000);near(standard.a.water,219000000);near(standard.b.water,26280000);
near(standard.a.cost,45552000);near(standard.b.cost,24177600);near(standard.threshold,188.40579710144928);
const growth=compute({...defaults,...presets.growth});assert.ok(growth.b.energy>growth.a.energy);assert.ok(growth.b.energy/growth.b.output<growth.a.energy/growth.a.output);
const threshold=compute({...defaults,demand:standard.threshold});near(threshold.a.energy,threshold.b.energy);
const unchanged=compute({...defaults,efficiency:0,pueB:defaults.pueA});near(unchanged.a.energy,unchanged.b.energy);
const dry=compute({...defaults,...presets.dry});assert.ok(dry.b.water<standard.b.water);assert.ok(dry.b.energy>standard.b.energy);
const zero=compute({...defaults,wueA:0,wueB:0,rate:0,co2A:0,co2B:0});near(zero.a.water,0);near(zero.b.cost,0);
assert.equal(el('metrics').children.length,7);assert.equal(el('normalized').children.length,12);
apply(presets.growth);assert.equal(el('demand').value,'200');assert.match(el('rebound').textContent,/outweigh/);
el('mw').validity.valid=false;update();assert.ok(el('results').hidden);assert.match(el('error').textContent,/valid/);
el('mw').validity.valid=true;apply();assert.equal(el('results').hidden,false);
console.log('PASS: exact baseline and alternative, cost, water, break-even, rebound, water trade-off, zero factors, rendered rows, preset, invalid inputs and reset');
