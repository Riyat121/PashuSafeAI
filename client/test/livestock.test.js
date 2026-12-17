import test from 'node:test';
import assert from 'node:assert/strict';
import QRCode from 'qrcode';
import jsQR from 'jsqr';

test('opaque registration reference survives a local QR round trip',async()=>{
  const ref=crypto.randomUUID();
  const data=QRCode.create(ref,{errorCorrectionLevel:'M'}).modules;
  const scale=6,n=(data.size+8)*scale;
  const pixels=new Uint8ClampedArray(n*n*4).fill(255);
  for(let i=0;i<n;i++) for(let j=0;j<n;j++){
    const x=Math.floor(i/scale)-4,y=Math.floor(j/scale)-4;
    if(x>=0&&x<data.size&&y>=0&&y<data.size&&data.get(y,x)){
      const p=(j*n+i)*4;
      pixels.fill(0,p,p+3);
    }
  }
  assert.equal(jsQR(pixels,n,n).data,ref);
  pixels.fill(255);
  assert.equal(jsQR(pixels,n,n),null);
});
