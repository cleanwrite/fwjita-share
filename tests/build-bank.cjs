// Extract just the pitched guitar zones from the Apache-2.0 Sonivox bank bundled with alphaTab.
const fs=require('node:fs'),data=fs.readFileSync('assets/alphatab/sonivox.sf2')
const base=data.indexOf('smpl')+8,headers=data.lastIndexOf('shdr')+8
const programs={steel:[[54,9],[63,32],[84,107]],nylon:[[48,35],[91,40]],muted:[[55,48],[85,54]]}
const samples={}
for(const ranges of Object.values(programs))for(const [,id] of ranges){
 const off=headers+46*id+20
 const [start,end,loop,stop,rate]=[0,4,8,12,16].map(x=>data.readUInt32LE(off+x))
 if(!(start<loop&&loop<stop&&stop<=end))throw Error('Invalid Sonivox sample')
 const pcm=data.subarray(base+2*start,base+2*end)
 samples[id]=[rate,loop-start,stop-start,pcm.toString('base64')]
}
fs.writeFileSync('assets/js/strings-bank.js','// Guitar samples extracted from sonivox.sf2. Copyright 2004-2006 Sonic Network Inc. Apache-2.0, see assets/alphatab/soundfont-LICENSE.txt\nwindow.fwStrings='+JSON.stringify({programs,samples})+';\n')
