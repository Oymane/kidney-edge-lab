"""Build the two English PDF deliverables with ReportLab. Run from the repository root."""
from pathlib import Path
import os
import json
import statistics as st
from reportlab.pdfgen import canvas
from reportlab.lib.colors import HexColor
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfbase import pdfmetrics
from reportlab.platypus import Paragraph
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.pagesizes import A4
from xml.sax.saxutils import escape

fonts = Path(os.environ.get("WINDIR", "C:/Windows"))/"Fonts"
for name,file in zip(["Body","Bold","Title","Mono"],["segoeui","segoeuib","georgia","consola"]):
    pdfmetrics.registerFont(TTFont(name,str(fonts/(file+".ttf"))))
pdfmetrics.registerFontFamily("Body", normal="Body", bold="Bold")
W,H=A4
M=43
U=W-2*M
ink="#123D3E"
green="#08765F"
blue="#3D5F99"
muted="#4D6769"
rust="#A34C2D"
grey="#E2EAE6"
repo="https://github.com/Oymane/kidney-edge-lab"
out=Path("submission")
out.mkdir(exist_ok=True)
trials=json.loads(Path("evidence/docker/summary.json").read_text())["trials"]
models=json.loads(Path("evidence/training.json").read_text())["models"]

def text(x,y,s,size=10,font="Body",color=ink,right=False):
    c.setFont(font,size)
    c.setFillColor(HexColor(color))
    (c.drawRightString if right else c.drawString)(x,H-y,str(s))
def box(x,y,w,h,color):
    c.setFillColor(HexColor(color))
    c.rect(x,H-y-h,w,h,stroke=0,fill=1)
def start(file,kind):
    global c,doc,num
    doc=kind
    num=0
    c=canvas.Canvas(str(out/file),pagesize=A4)
    c.setTitle("Kidney Edge Lab | "+kind)
    c.setAuthor("G4")
def page(tag,title=None):
    global y,num
    num+=1
    box(M,28,10,10,green)
    text(M+17,37,"G4   /   KIDNEY EDGE LAB",9,"Bold")
    text(W-M,37,doc.upper(),9,"Bold",muted,True)
    box(M,49,U,1,grey)
    text(M,73,tag.upper(),10,"Bold",green)
    y=84
    if title: p(title,24,29,13,"Title",ink)
def end():
    print(doc,num,"content bottom",int(y))
    box(M,H-42,U,1,grey)
    text(M,H-24,"VIRTUALIZATION AND CLOUD INFRASTRUCTURE     /     DEC 2026",8,"Bold",muted)
    text(W-M,H-24,f"{num:02}",10,"Bold",green,True)
    c.showPage()
def p(s,size=11.0,leading=15.8,gap=9,font="Body",color="#1F3F44",x=M,width=U):
    global y
    para=Paragraph(s,ParagraphStyle('base',fontName=font,fontSize=size,leading=leading,textColor=HexColor(color)))
    _,ph=para.wrap(width,900)
    para.drawOn(c,x,H-y-ph)
    y+=ph+gap
def h(s):
    global y
    y+=5
    p(s,14,18,5,"Bold",ink)
def cap(s):
    p(s,9.3,12.5,10,"Body",muted)
def call(s):
    global y
    y+=4
    start=y
    y+=3
    p(s,11.2,15.6,4,"Bold",green,M+12,U-16)
    box(M,start,3,y-start,green)
    y+=10
def code(*lines):
    global y
    y+=3
    box(M,y,U,len(lines)*14+15,ink)
    for i,line in enumerate(lines):
        text(M+10,y+17+i*14,line,9.6,"Mono","#EAFFF6")
    y+=len(lines)*14+25
def table(rows,widths,height=23,size=9.9,left=1):
    global y
    cols=[v/sum(widths)*U for v in widths]
    y+=4
    for i,row in enumerate(rows):
        box(M,y,U,height,ink if i==0 else ("#F0F5F3" if i%2 else "#FAFBFA"))
        x=M
        for j,(label,w) in enumerate(zip(row,cols)):
            f="Bold" if not i or j==0 else "Body"
            fs=min(size,(w-12)*size/max(0.1,pdfmetrics.stringWidth(str(label),f,size)))
            if fs<8: print("small",label,fs)
            text(x+7 if j<left else x+w-7,y+height/2+size*.33,label,fs,f,"#FFFFFF" if not i else ink,j>=left)
            x+=w
        y+=height
    y+=10
def bars(labels,values,unit,maximum,colors=None):
    global y
    for i,(label,v) in enumerate(zip(labels,values)):
        text(M,y+12,label,10,"Bold")
        box(M+119,y+4,U-203,10,grey)
        box(M+119,y+4,(U-203)*v/maximum,10,(colors or [blue,green])[i])
        text(W-M,y+12,unit(v),10,"Bold",ink,True)
        y+=21
    y+=4
def shots(files,labels,height=217):
    global y
    step=U/len(files)
    for i,(f,label) in enumerate(zip(files,labels)):
        x=M+step*i+(step-height/2)/2
        box(x-1,y-1,height/2+2,height+2,grey)
        c.drawImage(f,x,H-y-height,width=height/2,height=height)
        text(M+i*step+5,y+height+15,label,9,"Bold",muted)
    y+=height+27
def med(mode,load,fn):
    return st.median(fn(t) for t in trials if t["mode"]==mode and t["concurrency"]==load)
def diagram():
    global y
    for n,(title,items) in enumerate([
        ("Direct",["JSON client","HTTPS · full","Cloud · 24 fields"]),
        ("Edge",["JSON client","HTTPS · edge","Cloud · 6 keys"])]):
        text(M,y+18,title,10.5,"Bold",blue if not n else green)
        for i,label in enumerate(items):
            x=M+62+i*154
            box(x,y,130,30,"#E7F2EE" if n else "#E9EFF9")
            text(x+9,y+19,label,10,"Bold")
            if i<2:
                text(x+133,y+19,">",12,"Bold",muted)
        y+=36
    y+=2

def finish():
    c.save()
