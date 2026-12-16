import {build} from 'esbuild'
import {readFileSync as read, writeFileSync} from 'node:fs'
const words=JSON.parse(read('words.json','utf8'))
for(const [field,count] of [['hook',5],['gates',4],['studio',4]]) {
 const a=words[field]
 if(!Array.isArray(a)||a.length!==count||!a.every(x=>typeof x==='string'&&x.trim()))throw Error(field+' needs '+count+' nonempty strings')
}
const kw=[].concat(Array.isArray(words.keyword)?words.keyword:[...words.keyword])
if(kw.length!==4||!kw.every(x=>typeof x==='string'&&x.trim())||!words.action?.trim())throw Error('keyword needs four TV cards (four letters or a list of four) and action is required.')
const timing=JSON.parse(read('timing.json','utf8'))
if(!(timing.duration>0)||timing.keys.some((k,i)=>i&&(k[0]<=timing.keys[i-1][0]||k[1]<timing.keys[i-1][1])))throw Error('timing.json keys must increase')
const bundled=await build({entryPoints:['film.js'],bundle:true,format:'esm',target:'es2022',write:false,minify:true,legalComments:'inline'})
const fonts=Object.fromEntries([...['inter','Anton-Regular'].map(f=>[f,'data:font/ttf;base64,'+read(f+'.ttf').toString('base64')]),['NotoSansKannada-Black','data:font/woff2;base64,'+read('NotoSansKannada-Black.woff2').toString('base64')]])
const html=read('player.html','utf8').replace('MUSIC_DATA',()=>read('music.mp3').toString('base64')).replace('FONT_DATA',()=>JSON.stringify(fonts)).replace('BUNDLE_HERE',()=>bundled.outputFiles[0].text.replaceAll('</script','<\\/script'))
writeFileSync('Preview.html',html)
