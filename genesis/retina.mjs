// SPDX-License-Identifier: MIT
// R06 experimental RGB-derived foveated sensor, not a biological retina simulation.
export function createRetina({rings=8,sectors=24,fovealRadius=0.075,centerGain=1,temporalGain=0.5}={}){
  const finite=(v,min,max)=>typeof v==="number"&&Number.isFinite(v)&&v>=min&&v<=max;
  if(!Number.isInteger(rings)||rings<2||rings>24||!Number.isInteger(sectors)||sectors<8||sectors>96||!finite(fovealRadius,0.01,0.3)||!finite(centerGain,0,4)||!finite(temporalGain,0,4))throw TypeError("invalid retina parameters");
  const lut=Array.from({length:256},(_,i)=>{const v=i/255;return v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4;});
  let previous=null,lastSequence=-1,lastTime=-1,lastGeometry=null;
  const cells=[{id:"fovea-0",x:0,y:0,r:fovealRadius/3}];
  for(let ring=0;ring<rings;ring++){
    const t=ring/(rings-1),radius=fovealRadius*(Math.SQRT2/fovealRadius)**t;
    const count=Math.max(8,Math.round(sectors*(0.6+0.4*t)));
    const halfWidth=ring===0?fovealRadius/3:(radius-fovealRadius*(Math.SQRT2/fovealRadius)**((ring-1)/(rings-1)))/2;
    for(let i=0;i<count;i++){const a=2*Math.PI*(i+(ring%2)/2)/count;cells.push({id:`r${ring}-${i}`,x:radius*Math.cos(a),y:radius*Math.sin(a),r:Math.max(fovealRadius/4,halfWidth)});}
  }
  function encode({width,height,rgb,sequence,timeMs,gazeX=0.5,gazeY=0.5}){
    if(!Number.isInteger(width)||!Number.isInteger(height)||width<2||height<2||width>4096||height>4096||!(rgb instanceof Uint8Array)||rgb.length!==width*height*3||!Number.isSafeInteger(sequence)||sequence<=lastSequence||!finite(timeMs,0,Number.MAX_SAFE_INTEGER)||timeMs<=lastTime||!finite(gazeX,0,1)||!finite(gazeY,0,1))throw TypeError("invalid or stale frame");
    const geom=`${width}:${height}:${gazeX}:${gazeY}`,continuous=previous!==null&&geom===lastGeometry;
    const sample=(x,y)=>{
      if(x<0||x>1||y<0||y>1)return null;
      const px=x*(width-1),py=y*(height-1),ix=Math.floor(px),iy=Math.floor(py),jx=Math.min(width-1,ix+1),jy=Math.min(height-1,iy+1),u=px-ix,v=py-iy;
      return [0,1,2].map(c=>lut[rgb[(iy*width+ix)*3+c]]*(1-u)*(1-v)+lut[rgb[(iy*width+jx)*3+c]]*u*(1-v)+lut[rgb[(jy*width+ix)*3+c]]*(1-u)*v+lut[rgb[(jy*width+jx)*3+c]]*u*v);
    };
    const lum=c=>0.2126*c[0]+0.7152*c[1]+0.0722*c[2];
    const rod=c=>0.08*c[0]+0.65*c[1]+0.27*c[2];
    const values=[],events=[];
    const sx=Math.min(width,height)/width,sy=Math.min(width,height)/height;
    for(let i=0;i<cells.length;i++){
      const c=cells[i],x=gazeX+c.x*sx,y=gazeY+c.y*sy,mid=sample(x,y);
      if(!mid){values.push(null);continue;}
      const outer=[[c.r,0],[-c.r,0],[0,c.r],[0,-c.r]].map(([dx,dy])=>sample(x+dx*sx,y+dy*sy)).filter(Boolean);
      const surround=outer.length?outer.reduce((s,v)=>s+lum(v),0)/outer.length:lum(mid);
      const brightness=lum(mid),contrast=centerGain*(brightness-surround);
      const prior=continuous?previous[i]:null,delta=prior===null?0:temporalGain*(brightness-prior);
      values.push(brightness);
      events.push({id:c.id,x,y,rod:rod(mid),redGreen:mid[0]-mid[1],blueYellow:mid[2]-(mid[0]+mid[1])/2,on:Math.max(0,contrast),off:Math.max(0,-contrast),temporalOn:Math.max(0,delta),temporalOff:Math.max(0,-delta)});
    }
    previous=values;lastSequence=sequence;lastTime=timeMs;lastGeometry=geom;
    return {schema:"genesis.retina/1",sequence,timeMs,gazeX,gazeY,temporalReset:!continuous,receptors:events};
  }
  return {encode,reset(){previous=null;lastGeometry=null;},layout(){return cells.map(c=>({...c}));}};
}
