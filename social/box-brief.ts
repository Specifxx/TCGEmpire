// CLI only. PUBLIC_DATA_MODE=files node --import tsx social/box-brief.ts AU /tmp/RiftCompare-AU.mp4
// Uses the committed release, never live merchant requests or a social account.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { COUNTRY_LIST } from "../src/lib/country";
import { boxPrices } from "../src/lib/box-prices";
import { formatMoney } from "../src/lib/format";

const ink = "#f3f7fe", mint = "#63f6c7", muted = "#bac9e3";
const label = (x: number, y: number, size: number, value: string, colour = ink, weight = 700) =>
  '<text x="'+x+'" y="'+y+'" font-size="'+size+'" font-weight="'+weight+'" fill="'+colour+'">'+
  value.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;")+'</text>';
function frame(i: number, line: string, content: string, stamp: string) {
  return '<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1920" font-family="Inter,DejaVu Sans,sans-serif">'+
    '<defs><linearGradient id="bg" x2=".3" y2="1"><stop stop-color="#183d56"/><stop offset=".65" stop-color="#0a1329"/></linearGradient></defs>'+
    '<rect width="1080" height="1920" fill="url(#bg)"/>'+
    [260,330,400,470].map(r=>'<circle cx="950" cy="0" r="'+r+'" fill="none" stroke="#63f6c7" opacity=".18" stroke-width="3"/>').join("")+
    label(90,245,45,"RiftCompare",mint)+label(90,365,36,line,muted)+content+
    label(90,1450,32,stamp,muted,500)+label(90,1504,31,"Item prices before shipping. Stock can change.",muted,500)+
    [0,1,2,3,4].map(n=>'<rect x="'+(90+n*170)+'" y="1575" width="155" height="8" rx="4" fill="'+(n<=i?mint:"#33445e")+'"/>').join("")+'</svg>';
}

async function main() {
  const [region, out] = process.argv.slice(2);
  const market = COUNTRY_LIST.find(m => m.code === region);
  if (!market || !out?.endsWith(".mp4") || process.env.PUBLIC_DATA_MODE !== "files") throw Error("Use files mode, a market code and a new .mp4 output path");
  const meta = JSON.parse(readFileSync("data/public/meta.json", "utf8"));
  const time = Date.parse(meta.generatedAt);
  if (!(time <= Date.now() && Date.now() - time <= 36 * 3600000)) throw Error("Missing or stale price snapshot");
  const { getSealedGroups } = await import("../src/lib/sealed-import");
  const picks = boxPrices(await getSealedGroups(market.code)).filter(b=>b.median != null).slice(0,3);
  if (picks.length !== 3) throw Error("Insufficient comparable boxes");
  const stamp = market.label+"  /  "+new Date(time).toLocaleDateString("en-GB",{day:"numeric",month:"short",year:"numeric",timeZone:"UTC"})+"  /  "+market.currency;
  const money = (c: number) => formatMoney(c, market.currency);
  const slides = [frame(0,"RIFTBOUND    /    BOOSTER BOXES",
    label(85,615,100,"Which box")+label(85,740,100,"costs least?")+
    label(90,1000,58,"Three sets.")+label(90,1090,58,"One price check.",mint)+label(90,1280,39,"At least three stores per set",muted),stamp)];
  for (const [i, b] of picks.reverse().entries()) {
    const median = b.median!;
    const name = b.name.replace(/ Booster Box$/,"");
    const bar = (y: number, length: number, fill: string) =>
      '<rect x="90" y="'+y+'" width="'+length+'" height="21" fill="'+fill+'" rx="10"/>';
    slides.push(frame(i+1,"0"+(3-i)+"    /    "+b.count+" STORES",
      label(85,560,Math.min(96, Math.floor(1300/name.length)),name)+label(90,640,48,"Riftbound booster box",muted)+
      label(90,850,36,"LOWEST LISTED PRICE",mint)+label(84,993,122,money(b.low),mint)+
      bar(1040,Math.round(780*b.low/median),mint)+label(90,1200,44,"Store median   "+money(median))+
      bar(1240,780,muted),stamp));
  }
  slides.push(frame(4,"RIFTBOUND    /    BOOSTER BOXES",
    label(85,565,88,"Compare before")+label(85,670,88,"you buy.")+
    picks.map((b,i)=>label(90,855+110*i,46,b.name.replace(/ Booster Box$/,""))+label(565,855+110*i,46,money(b.low),mint)).join("")+
    label(90,1300,55,"riftcompare.com/sealed",mint),stamp));
  const dir = mkdtempSync(join(tmpdir(),"rc-brief-"));
  try {
    for (const [i, svg] of slides.entries()) await sharp(Buffer.from(svg)).png().toFile(join(dir,i+".png"));
    // Original quiet arpeggio. No external recordings or music licences.
    const audio = Buffer.alloc(48000*20*2);
    for (let i=0;i<audio.length/2;i++) {
      const t=i/48000, beat=Math.floor(t*2), u=t-beat/2;
      const f=[220,330,440,494,392,330,294,247][beat%8];
      const env=Math.sin(Math.PI*u*2)*Math.exp(-4*u);
      audio.writeInt16LE(Math.round(5500*env*(Math.sin(2*Math.PI*u*f)+0.35*Math.sin(Math.PI*u*f))),i*2);
    }
    writeFileSync(join(dir,"music.raw"),audio);
    execFileSync("ffmpeg",["-nostdin","-n","-loglevel","error","-framerate","1/4","-i",join(dir,"%d.png"),
      "-f","s16le","-ar","48000","-ac","1","-i",join(dir,"music.raw"),
      "-vf","fps=24,drawbox=x=0:y=0:w=1080:h=10:color=0x63f6c7:t=fill,fade=t=in:d=0.2,fade=t=out:st=19.7:d=0.3",
      "-threads","3","-t","20","-c:v","libx264","-preset","veryfast","-crf","19","-pix_fmt","yuv420p","-movflags","+faststart","-c:a","aac",out]);
  } finally { rmSync(dir,{recursive:true,force:true}); }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
