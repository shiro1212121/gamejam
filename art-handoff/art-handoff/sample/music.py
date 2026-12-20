"""搜神榜 · 桃源掷趣  /  原创器乐与拟音。 python music.py 生成 work/mix.wav"""
from pathlib import Path
import numpy as np
from scipy import signal as sig
from scipy.io import wavfile
fs=48000
rng=np.random.default_rng(923)
r=rng.uniform
tau=2*np.pi
def t(d): return np.arange(round(fs*d))/fs
def hz(n): return 440*2**((n-69)/12)
def rise(a,d): return 1-np.exp(-np.maximum(a,0)/d)
def tail(a,d): return np.clip((a[-1]-a)/d,0,1)
def sine(f,a): return np.sin(tau*f*a)
def osc(f): return np.sin(tau/fs*np.cumsum(f))
def unit(x): return x/(np.mean(x*x)**.5+1e-12)
def band(x,lo,hi):
    return sig.sosfilt(sig.butter(2,[lo,hi],btype='bandpass',fs=fs,output='sos'),x)
def air(a,lo,hi): return unit(band(rng.normal(size=a.size),lo,hi))
def color(a,f,q=6):
    return unit(sig.lfilter(*sig.iirpeak(f,q,fs),rng.normal(size=len(a))))
g={k:np.zeros((2,fs*36)) for k in ('silk','flute','bed','drum','wind','gem','dice','hit','bamboo','paper','tiger','pipa','bass','props','sparks')}
def mix(group,start,x,vol,pan=0):
    j=round(start*fs)
    l=max(-j,0)
    u=min(len(x),fs*36-j)
    if u<=l: return
    ang=np.pi/4*(1+pan)
    g[group][:,l+j:u+j]+=np.array([[np.cos(ang)],[np.sin(ang)]])*vol*x[l:u]
def pl(s,n,v=.7,p=0,bend=0,short=False):
    f=hz(n+r(-.04,.04)); a=t((.78 if short else 2.28)*(295/f)**.2)
    # 按弦滑音，琴码前方偏心触弦，弦刚性引起高次泛音偏移
    b=rise(a-.085,.05)*np.exp(-np.maximum(a-.24,0)*2.9)
    clock=np.cumsum(1+.005*np.exp(-62*a)+.0017*b*sine(5,a)+bend*.0575*b)/fs
    x=np.zeros_like(a)
    pos=r(.125,.194)
    for k in range(1,min(19,int(11600/f))):
        freq=f*k*(1+.00012*k*k)**.5
        amp=np.sin(pos*k*np.pi)*k**(-1.09)*(1+.5*np.exp(-((freq-410)/160)**2))
        decay=((5.35 if short else 2.31)+(.20 if short else .087)*k*k**.85)*(f/315)**.31
        x+=amp*np.sin(tau*freq*clock+r(-.18,.18))*np.exp(-decay*a)
    click=(.19*air(a,1100,5700)+.13*color(a,485))*np.exp(-a*112)
    x=(x+click)*rise(a,.00077)*tail(a,.18)
    mix('silk',s,x,v*(340/f)**.23,p)
def di(s,n,d,v=.7,p=0,slide=-1,end=0):
    a=t(d+.127)
    lv=np.interp(a,[0,.055,d*.64,d-.01,d+.12],[0,1,.83,.74,0])
    k=r(5.4,6.6)
    trem=sine(k,a)*rise(a-.07,.18)
    nse=air(a,5,24)
    f=hz(n+slide*np.exp(-a/.033)+end*rise(a-(d-.062),.05)+.12*trem+.014*nse)
    ph=tau/fs*np.cumsum(f)
    rust=air(a,1900,6200)
    buzz=air(a,36,185)
    x=(np.sin(ph)+.215*np.sin(2*ph+.28)+(.139+.047*buzz)*np.sin(3*ph+.54)+.077*np.sin(4*ph)+.056*np.sin(5*ph+.095*rust))
    breath=(air(a,600,3200)*.093+rust*.037+color(a,hz(n)*2,18)*.055)
    x=x*(1+.048*nse+.061*trem)+breath*(1+1.65*np.exp(-a*24))
    mix('flute',s,x*lv,v,p)
def swell(s,d,notes,v):
    a=t(d)
    for i,n in enumerate(notes):
        for j in [-1,1]:
            f=hz(n+r(-.05,.05))
            ph=tau*f*(a+r()+.000067*sine(r(2,4),a))
            x=np.sin(ph)+.25*np.sin(2*ph+.2)+.14*np.sin(3*ph)+.1*np.sin(4*ph)
            env=np.interp(a,[0,d*.2,d*.61,d],[0,1,.92,0])*(1+.12*sine(r(1,2),a))
            mix('bed',s,x*env,v*(1 if i==0 else .58),j*.59)
def ring(s,f,d,v,p,group='gem',metal=False):
    a=t(d)
    x=np.zeros_like(a)
    partials=[1,1.497,2.02,2.71,3.9,5.63] if metal else [1,2.39,3.84,5.17,6.51,8.2]
    for i,k in enumerate(partials):
        if k*f>15400: break
        x+=sine(k*f,a)*(1+.18*sine(r(2,9),a))*np.exp(-a*(5+i*2)/d)/(1+i)**1.45
    mix(group,s,x*rise(a,.0014)*tail(a,.09),v,p)
def harp(s,notes,step,v,p=0):
    for j,n in enumerate(notes):
        pl(s+j*step+r(-.004,.004),n,v*(.81+.41*j/len(notes)),p+.22*(j/len(notes)-.5))
def drum(s,v=1,p=0,lo=1,group='drum'):
    a=t(.89/lo**.46); f=lo*(66+86*np.exp(-a*36)+59*np.exp(-a*140))
    x=osc(f)*np.exp(-a*6.6)+.46*osc(f*1.58)*np.exp(-a*8)+.36*osc(f*2.15)*np.exp(-a*10)
    x+=.29*air(a,170,740)*np.exp(-a*26)+.29*air(a,880,3800)*np.exp(-a*117)
    mix(group,s,x*rise(a,.0014)*tail(a,.07),v,p)
def wood(s,v,p,k=1):
    a=t(.18)
    mix('drum',s,(sine(816*k,a)+.65*sine(1510*k,a)+.6*air(a,520,6200))*np.exp(-a*52)*rise(a,.0004),v,p)
def cym(s,v,p,back=False):
    a=t(1.46); x=air(a,4700,11500)+.36*air(a,2200,5700)
    x*=np.exp(-a*3.8)*rise(a,.006)
    mix('drum',s-a[-1] if back else s,x[::-1] if back else x,v,p)
def bamboo(s,n,v,p=0,high=True):
    # 竹片琴，短音带竹筒共鸣
    a=t(.42 if high else .53)
    f=hz(n+r(-.018,.018))*(1+.035*np.exp(-92*a))
    ph=tau/fs*np.cumsum(f)
    x=(np.sin(ph)+.18*np.sin(2*ph)+.085*np.sin(3*ph))*np.exp(-a*(12 if high else 8))
    x+=.38*np.sin(ph*3.155)*np.exp(-a*34)+.2*np.sin(ph*5.21)*np.exp(-a*68)
    x+=.26*(color(a,1460,4)+.61*air(a,590,5600))*np.exp(-a*169)
    mix('bamboo',s,x*rise(a,.00081)*tail(a,.065),v,p)
def bob(s,f0,f1,d,v,p,group='bamboo'):
    # 快速上滑音作起跳，短促下滑音作缓冲
    a=t(d)
    f=f0+(f1-f0)*(1-(1-a/d)**2)
    ph=tau*np.cumsum(f)/fs
    x=(np.sin(ph)+.32*np.sin(2.0*ph)+.15*np.sin(3*ph))*np.sin(np.pi*a/d)**.8
    mix(group,s,x,v,p)
def gust(s,d,v,p=0,gr='wind',speed=1):
    for sign in [-1,1]:
        a=t(d)
        e=a/d
        x=air(a,110*speed,480*speed)*.91+air(a,380*speed,1950*speed)*.57+air(a,1800*speed,min(7000*speed,16200))*.15
        env=np.sin(np.pi*e)**2*np.exp(-.7*e)*(1+.42*sign*(e-.5))
        mix(gr,s-.47*d,x*env,v,np.clip(p+sign*.45,-1,1))
# 骰子撞击木台，玉石泛音和骰盅摇动
def tap(s,v,p,k=1):
    a=t(.24)
    x=(.7*air(a,860,6200)+.55*air(a,3500,12900))*np.exp(-176*a)
    for f,d,l in [(209,46,.68),(533,71,.71),(1170,97,.61),(2790,84,.46),(3896,45,.33),(6270,77,.21)]:
        x+=l*sine(f*k,a)*np.exp(-a*d)
    mix('dice',s,x*rise(a,.00022),v,p)
def throw(s,p,v):
    gust(s+.13,.48,.52*v,p,'wind',1.75)
    for j,dt in enumerate([-.065,-.031,.019,.036,.083]):
        tap(s+dt,v*r(.15,.31),p+r(-.049,.049),r(1.1,1.66))
    gust(s+.472,.3,.34*v,p,'wind',2.05)
    for dt,l in [(.55,1.12),(.566,.34),(.79,.67),(.868,.31),(.908,.19)]:
        tap(s+dt,v*l,p,r(.84,1.16))
    drum(s+.55,.43*v,p,2.0,'dice')
def clash(s,p,defend):
    v=.73 if defend else .78
    gust(s-.105,.194,.31,-p,'hit',1.87)
    gust(s-.021,.133,.19,p,'hit',3.5)
    drum(s,v,p,1.61 if defend else 1.22,'hit')
    a=t(.67)
    x=air(a,590,6700)*np.exp(-a*24)+air(a,84,910)*np.exp(-a*9)
    mix('hit',s,x*rise(a,.001),v*.22,p)
    ring(s+.002,1514 if defend else 874,1.03,.29 if defend else .08,p,'hit',True)
    ring(s,968 if defend else 304,1.18,.425 if defend else .14,p,'hit',True)
    ring(s+.005,1840 if defend else 639,.62,.32 if defend else .12,p,'hit',True)
    for j in range(8): tap(s+r(.07,.3),r(.04,.17),r(-.64,.64),r(.75,1.78))
    cym(s,.037,p)
# 纸偶翻面，搓纸细粒、弯折弹响、二次回落
def flip(s,p,k,v):
    a=t(.245*k)
    u=a/k
    touch=np.interp(u,[0,.027,.049,.075,.084,.106,.128,.158,.187,.205,.245],[0,.24,.73,.57,.84,.12,.42,.28,.19,.077,0])
    rub=(.68*air(a,1200,5300)+.25*air(a,4100,12500)+.46*color(a,1170/k,2))*(1+.46*air(a,44,185))
    mix('paper',s-.089*k,rub*touch,.318*v,p-.082)
    for _ in range(37):
        off=r(-.086,.126)*k
        b=t(r(.0038,.016))
        cr=(air(b,1850,9450)+.49*color(b,r(1800,4200),5))*np.exp(-b*r(250,610))*rise(b,.00013)
        amp=(1-abs(off)/.15)*r(.21,.58)
        mix('paper',s+off,cr,v*amp,np.clip(p+r(-.14,.14),-.98,.98))
    for off,amp,pitch in [(-.024,.36,1.32),(.0,1,.94),(.014,.43,1.17),(.068,.71,1.24),(.101,.26,.92)]:
        b=t(.088)
        f=pitch*(290+460*np.exp(-107*b))/k
        ph=tau/fs*np.cumsum(f)
        # 纸张本体的低频噗声，搭配较硬的纸边高频回弹
        snap=(.67*np.sin(ph)+.29*np.sin(1.64*ph)+.42*air(b,375,1250))*np.exp(-84*b)
        snap+=(air(b,1360,8200)*.58+color(b,2190,2)*.62)*np.exp(-235*b)
        mix('paper',s+off*k,snap*rise(b,.00015),amp*v,p+.06)
# 双声道木厅混响
def top_rms(x):
    z=x.reshape(2,-1,2400)
    return np.percentile(np.mean(z*z,axis=(0,2))**.5,98)
def reverb(x,length):
    wet=np.zeros_like(x)
    for i in range(2):
        a=t(length)
        ir=(air(a,170,4290)+.4*air(a,3900,7100)*np.exp(-a*12))*rise(a-.024,.039)*np.exp(-a*6.86/length)
        ir/=np.linalg.norm(ir)*1.89
        for j in [.034,.051,.078,.123,.226]:
            ir[int(fs*(j+r(-.005,.005)))]+=r(.09,.28)
        wet[i]=sig.fftconvolve(.71*x[i]+.29*x[1-i],ir)[:x.shape[1]]
    return wet
# 近琴码拨奏与轮指。交替触弦方向，偏短的梨形琴体共鸣。
def pipa(s,n,v=.68,p=-.24,bend=0,down=1):
    f=hz(n+r(-.045,.045))
    a=t(.59*(315/f)**.16)
    b=rise(a-.041,.034)*np.exp(-np.maximum(0,a-.144)*6)
    ph=tau*f*np.cumsum(1+.011*np.exp(-a*74)+bend*.057*b+.004*sine(6.3,a)*b)/fs
    x=np.zeros_like(a)
    pos=r(.07,.111)
    for k in range(1,min(17,int(10000/f))):
        tone=f*k
        body=1+.71*np.exp(-((tone-575)/155)**2)+.28*np.exp(-((tone-1120)/185)**2)
        amp=body*np.sin(pos*k*np.pi)/k**1.1
        x+=amp*np.sin(ph*k*(1+.00007*k*k)**.5+.043*k*down)*np.exp(-a*(7.4+.41*k**1.28))
    strike=.67*air(a,1010,4270)+.31*color(a,740,9)
    x+=.22*strike*np.exp(-a*114)
    mix('pipa',s,x*rise(a,.00033)*tail(a,.105),v*(347/f)**.22,p)
def roll(s,d,n,v=.5,p=-.27):
    m=max(3,round(d/.061))
    for j in range(m):
        pipa(s+j*d/m+r(-.004,.004),n,v*r(.72,1.08)*(.72+.36*np.sin(j*np.pi/m)),p,.13,(-1)**j)
def bass(s,n,v=.52,d=.49):
    # 低音阮拨弦
    a=t(d)
    f=hz(n)*(1+.017*np.exp(-a*71))
    ph=tau/fs*np.cumsum(f)
    x=(np.sin(ph)+.62*np.sin(ph*2.001)+.28*np.sin(3.006*ph)+.18*np.sin(4.011*ph)*np.exp(-a*8))
    x+=.33*color(a,330,5)*np.exp(-a*58)
    mix('bass',s,x*np.exp(-a*3.72)*rise(a,.0024)*tail(a,.101),v,-.04)
def gong(s,d,p,v):
    a=t(d)
    ph=tau*np.cumsum(215.-34*np.exp(-a*16))/fs
    x=sum(np.sin(k*ph+r(0,2.1))*np.exp(-a*(3+k*.25))/k**.69 for k in (1.,1.93,2.67,3.36,4.53,5.84,7.41,12.7,19.4))
    x+=air(a,1800,6200)*np.exp(-a*9)*.52
    mix('drum',s,x*rise(a,.018)*tail(a,.18),v,p)
def chim(s,n,d=.94,v=.4,p=.32,gr='gem'):
    ring(s,hz(n),d,v,p,gr)
    ring(s+.006,hz(n)+4.6,d*.79,v*.26,p-.15,gr)
def fl(s,beat,seq,v=.7,p=.13):
    # 笛语，起音滑按，短倚音重复
    for entry in seq:
        i,n,k=entry[:3]
        f=entry[3] if len(entry)>=4 else 1.
        if len(entry)>4:
            di(s+beat*i-.078,entry[4],.043,v*f*.59,p,-.2,-.48)
        di(s+beat*i,n,k*beat*.86,v*f,p,-1.35 if k>.65 else -.53,(-.48 if k>1 else .14))
maj=(38,45,50,54,57,62)
vi=(35,42,47,50,54,59)
iv=(31,38,43,47,50,57)
V=(33,40,45,52,57,61)
ii=(40,47,52,55,59,64)
# 桃花溪。120 BPM，商、角、徵短句在竹笛与琵琶之间接续。
def field(s,b,cs,level=1):
    for j,c in enumerate(cs):
        z=s+4*b*j
        swell(z-.2,4.7*b,[c[0]+12,c[1]+12,c[3],c[5]],level*.58)
        harp(z,c[1:5],.025,.44*level,-.21)
        for i,h,w in [(0,0,.77),(1.54,1,.39),(2,0,.63),(3.54,1,.36)]:
            bass(z+i*b,c[h],w*level,.46 if i%1==0 else .268)
        for i,h in [(1,2),(1.55,4),(2.5,3),(3,2),(3.55,4)]:
            pl(z+i*b+r(-.006,.006),c[h]+(12 if i==2.5 else 0),(.39 if i%1==0 else .28)*level,.28,0,True)
        for i in [1,3]:
            bamboo(z+i*b,c[3]+12,.33*level,.4)
            bamboo(z+i*b+.012,c[4]+12,.29*level,.24)
            wood(z+i*b,.21*level,-.39,.8)
        for i in [1.56,2.56,3.75]:
            if j%2 and i==3.75: continue
            wood(z+i*b,.139*level,.35,1.17)
        for i,k in [(0,.48),(2,.31)]:
            drum(z+i*b,k*level,.04,2.14)
field(.20,.5,[maj,vi,iv,maj,ii,V])
theme=[(0,74,.46,1.1),(.53,78,.46,1),(1,81,.91,1.04,83),(2,83,.4,.83),(2.5,81,.42,.89),(3,78,.66),
       (4,76,.44,.93),(4.54,74,.4,.91),(5,71,1.07,1,74),(6.52,69,.34,.81),(7,71,.53),
       (8,74,1.42,1.03,76),(9.55,76,.39,.85),(10,78,.74,.91),(11,74,.67,.83),
       (12,69,.47),(12.55,71,.43,.91),(13,74,1.72,1.04,78)]
fl(.2,.5,theme[2:7]+theme[8:10]+theme[11:],.625)
fl(.2,.5,[(16,76,.98),(17.08,78,.4,.9),(17.55,81,.43,.87),(18,83,.86,1,81),(19,81,.7),
            (20,78,.89,.94),(21.02,76,.44,.86),(21.55,74,.43,.78),(22,76,.82,.75)],.57)
for i,n,d in [(0,74,0),(.54,78,.57),(1,81,0),(2.56,81,0),(3,78,.5),(4,76,0),(4.54,74,0),(5,71,.86),(6,69,0),(6.55,71,0),(7,74,1.2),
              (8,74,0),(8.58,76,0),(9,78,.43),(9.54,76,0),(10,74,0),(10.5,71,0),(11,69,-.4),(12,66,0),(12.57,69,0),(13,74,0),
              (15,78,.56),(15.52,76,0),(16,74,.24),(17,71,0),(18,69,0),(18.58,71,0),(19,74,.58),(20,69,0),(21,64,0),(22,69,.32)]:
    pipa(.2+.5*i,n,.75 if i%1==0 else .47,-.29,d)
for s,d,n in [(1.76,.29,78),(3.73,.32,74),(7.17,.39,74),(11.25,.48,69)]:
    roll(s,d,n,.36)
for s in [5.91,11.75,28.15,33.24]:
    harp(s,[54,57,59,62,64,66,69,71,74,76,78,81],.026,.21 if s<28 else .34,.12)
# 林中斗法，节拍加快至每拍 404 毫秒。短音反拍，隔小节答句。
S=12.2
B=.404
battle=[vi,iv,V,vi,iv,V,vi,iv,V,V]
for i,c in enumerate(battle):
    s=S+4*B*i
    dark=i in [0,3,5,6,8,9]
    stop=4 if i<9 else 1.95
    sway=.67 if i in (1,7) else .91
    swell(s-.11,B*(stop+.26),[c[0],c[1],c[3],c[2]+12],.57)
    for beat in [0,.75,1.5,2,2.56,3.5]:
        if beat>=stop: continue
        bass(s+beat*B,c[0] if beat in [0,1.5,2] else c[1],(.77 if beat==0 else .58 if beat==2 else .4)*sway,.31)
    for j,w,k in [(0,.95,1.17),(.77,.42,2.12),(1.57,.53,1.77),(2,.83,1.33),(2.5,.32,2.51),(3,.48,2.24),(3.52,.37,2.4)]:
        if j>=stop: continue
        drum(s+j*B,w*sway,r(-.18,.18),k)
    for j in [.5,1,1.5,2.5,3,3.5]:
        if j>=stop: break
        wood(s+j*B,.228*sway if j%1 else .29*sway,-.37 if j%1 else .32,1.15 if j%1 else .85)
    harp(s,c[1:5],.022,.58,-.26)
    seq=[0,1,2,1,3,1,4,3] if dark else [2,3,4,3,2,1,2,3]
    for j,h in enumerate(seq):
        if j/2>=stop: break
        pl(s+j*B/2,c[h]+(12 if h<2 else 0),(.62 if j%2==0 else .43)*sway,.29,0,True)
    notes=([71,74,76,78,81,78,76,74] if dark else [69,71,74,76,74,71,69,66])
    if i in [5,9]: notes=[69,71,74,76,78,81,83,85]
    for j,n in enumerate(notes):
        if j/2>=stop: break
        if i in [1,7] and j%2: continue
        pipa(s+(j*.5)*B+r(-.005,.005),n,(.76 if j%2==0 else .56)*sway,-.23,.24 if not j%2 else 0,(-1)**j)
    if i in (0,2,3,5,6,8):
        roll(s+3.07*B,.296,notes[-2],.46,-.32)
        cym(s,.065,.21)
    if i in (0,3,6,9): gong(s,1.15,-.18,.26)
fl(S,B,[(0,71,1.4),(1.55,74,.35),(2,76,.73),(3,78,.74,1,81),(4,76,1.25,.8),(5.5,74,.38),(6,71,1.39),
        (8,69,.82),(9,71,.84),(10,74,1.48,1,76),(12,78,.69),(13,76,.46),(13.55,74,.43),(14,71,1.5)],.53)
fl(S,B,[(16,74,.8),(17,76,.45,.79),(17.5,78,.41,.83),(18,81,1.43,1.05,83),(20,76,1.18,.92),
        (22,74,.76),(23,71,.62),(24,69,.76),(25,71,.72),(26,74,1.45,1,76),(28,71,1.47),
        (30,69,1.18,.89),(32,76,.72),(33,78,.82),(34,81,1.32,1,83),(36,83,.44),(36.5,81,.42),(37,78,.48)],.52)
for s in [11.66,17.15,22.67,26.47]:
    for j in range(8):
        drum(s+j*.06,(.10+.042*j),(-1)**j*.34,2.44-.074*j)
for s in [12.2,18.63,22.95,27.38,28.36,33.78]: cym(s,.126,-.26,True)
# 破阵与归途
for i,n in enumerate([62,66,69,74,78,81]):
    pl(28.36+i*.084,n,1,.22,.38)
    pipa(28.36+i*.084,n,.63,-.19)
drum(28.36,.93,.05,1.28)
gong(28.36,1.67,.22,.35)
swell(28.27,1.63,[38,45,54,62],.61)
fl(28.36,.413,[(0,74,.43),(.5,78,.41),(1,81,1.42)],.54)
field(29.67,.55375,[maj,V],.85)
fl(29.67,.55375,theme[:6]+[(4,76,.7),(5,74,.83),(6,69,1.02,.91),(7,76,.54,.8)],.58)
for j,n in enumerate([74,78,81,78,76,74,71,69,69,71,74,76]):
    pipa(29.67+j*.276875,n,.52 if j%2==0 else .34,-.27)
harp(33.8,[50,57,62,66,69,74,78,81],.039,.51,.05)
harp(34.1,[38,45,50,54,57,62,66,69,74],.027,.75,-.16)
swell(34,1.91,[38,45,54,62],.69)
fl(34.1,.41,[(0,74,2.96,.92,78)],.56)
for z,n in [(34.54,78),(34.74,81),(35.01,86)]: pl(z,n,.73,.26,.37)
# 桃源微风、林叶、鸟鸣、檐铃
for s,d in [(0,11.73),(29.38,4.56)]:
    for sign in [-1,1]:
        a=t(d)
        e=rise(a,.12)*tail(a,.64)*(.95+.23*sine(r(.35,.72),a))
        x=air(a,236,950)*.56+color(a,374,5)*.29+air(a,1950,4750)*.32
        mix('wind',s,e*x,.101,sign*.65)
for s,p in [(.014,-.56),(.96,.61),(2.57,-.37),(4.04,.51),(6.87,.4),(8.52,-.65),(29.78,-.66),(31.42,.45),(32.72,-.46)]:
    for j in range(3 if s<1 else 2):
        a=t(r(.095,.175)); u=a/a[-1]
        f=r(1610,2160)+r(534,1080)*np.sin(u*r(2.7,4.5))+r(-293,308)*u
        mix('wind',s+j*.167,osc(f)*np.sin(np.pi*u)**1.43,.221 if s<1 else .121,p)
gust(.11,.87,.35,.03,speed=1.27)
for s,n,v,p in [(.45,86,.68,.32),(.53,81,.41,.19),(.88,90,.15,.51),(1.23,83,.15,.32),(30.03,81,.22,.36)]:
    chim(s,n,1.91,v,p)
for s,p,k,v in [(.77,-.23,1,.88),(8.02,-.23,.96,.86),(12.20,-.47,.98,.74),(12.20,.46,1.08,.74),
                (18.17,-.35,.83,.74),(19.72,.43,.99,.99),(21.55,.32,.84,.75),(22.95,-.08,1.29,1),(27.74,.39,1.07,.98)]:
    flip(s,p,k,v)
for s in [11.65,22.95,29.67,33.78]:
    gust(s,.94,.79,.03)
    gust(s+.042,.39,.38,-.12,speed=2.48)
# 骰子。动作龄 +0.55、+0.79 落地，+0.91 定面。
for i,s in enumerate([1.40,4.42,8.15,30.4]):
    throw(s,.12,1)
    chim(s+.91,[78,74,76,78][i],.78,.47,.19)
    chim(s+.953,[81,78,81,81][i],.92,.33,.29)
for j,start in enumerate([[13.02,13.18,13.32,13.47,13.62,13.77],[23.72,23.8,23.88,23.96,24.04,24.12]]):
    for i,s in enumerate(start):
        p=.43*(-1)**(i+1)
        throw(s,p,.56 if j==0 else .429)
        chim(s+.91,[66,69,71,74,76,78][i],.65,.237 if j==0 else .182,p)
for i in range(6):
    p=.39*(-1)**(i+1)
    for s in [15.72+.228*i,25.4+.046*i]:
        tap(s,.42,p,1.16)
        chim(s,[66,69,71,74,76,78][i],.79,.374 if s<24 else .25,p)
# 轻身跳、足落与木盒的闩扣
for s in [3.12,9.86,32.06]:
    gust(s+.08,.38,.55,-.1,speed=1.62)
    bob(s,309,835,.175,.69,-.15)
    bob(s+.53,425,196,.128,.53,.12)
    pl(s,69,.57,-.26,1.81,True)
    drum(s+.53,.57,.018,2.28,'hit')
    tap(s+.532,.395,.086,.72)
    chim(s+.55,74,.7,.27,.06)
    gust(s+.57,.29,.26,speed=2.39)
def knock(s,v,p=.19,k=1):
    a=t(.24)
    x=sum(w*sine(k*f,a)*np.exp(-a*d) for w,f,d in [(1,215,30),(.74,419,37),(.56,594,29),(.36,1019,47),(.23,1521,58)])
    x+=.65*air(a,530,4850)*np.exp(-a*164)
    mix('props',s,x*rise(a,.00069)*tail(a,.065),v,p)
knock(4,.82)
knock(4.061,.51,.22,1.27)
bob(3.942,296,639,.116,.42,.16,'props')
for s,k in [(6.03,1.22),(6.066,1.46),(6.276,.84)]:
    knock(s,.78,k=.98*k)
    tap(s,.37,.14,1.61)
a=t(.247)
x=osc((642+125*np.sin(a*21))* (1+.053*air(a,12,62)))*(.52+.31*sine(28,a))
mix('props',6.05,x*rise(a,.029)*tail(a,.072),.229,.18)
for s,n in [(6.32,74),(6.391,78),(6.464,81),(6.537,86),(6.636,90),(6.764,93)]:
    chim(s,n,1.37,.43 if n<90 else .28,-.26+(s-6.32)*1.31)
gust(6.34,.54,.38,speed=2.48)
gust(7.312,.29,.48,.17,speed=1.67)
bob(7.336,907,223,.119,.56,.32,'props')
knock(7.42,.75,.39,.79)
tap(7.45,.36,.39,.85)
chim(7.498,78,.72,.31,.3)
# 白虎落地、吃惊、撞晕
def bonk(s,v,p,k=1):
    a=t(.39)
    ph=tau/fs*np.cumsum(k*(139+301*np.exp(-a*48)+19*sine(12,a)*np.exp(-9*a)))
    x=(np.sin(ph)+.73*np.sin(2.07*ph)+.27*np.sin(3.29*ph))*np.exp(-a*15)
    x+=(.54*air(a,265,1650)+.28*color(a,1140,6))*np.exp(-a*123)
    mix('tiger',s,x*rise(a,.00094),v,p)
gust(10.532,.36,.76,.36,speed=1.54)
bonk(10.62,.96,.31,.74)
drum(10.62,.96,.32,1.34,'hit')
knock(10.7,.55,.39,.91)
bob(11.06,371,971,.139,.52,-.18,'tiger')
chim(11.15,83,.737,.46,-.1)
chim(11.203,88,.53,.275,.05)
bonk(19.47,.86,.36)
bob(19.511,348,142,.153,.43,.36,'tiger')
chim(19.805,90,1.13,.46,.33)
chim(19.951,93,.72,.24,.12)
bonk(21.55,.43,.29,1.34)
# 出鞘、剑光、虎爪、护符格挡
def slash(s,d,p,v,hard=0):
    gust(s+.51*d,d*1.12,v*.61,p,'hit',1.32)
    gust(s+.81*d,d*.64,v*.32,-p,'hit',2.28)
    a=t(d)
    f=(182+667*(a/d)**1.75)*(1+.018*air(a,37,121))
    x=osc(f)+.37*osc(2.17*f)
    mix('hit',s,x*np.sin(np.pi*a/d)**2,.117*v,p)
    if hard:
        a=t(.29)
        x=(air(a,110,810)+.61*air(a,830,5250))+ .43*osc(380*np.exp(-a*11)+74)
        mix('hit',s+d,x*rise(a,.0013)*np.exp(-a*16),.33*v,-p)
a=t(.421)
h=rise(a,.037)*tail(a,.072)
f=1050+761*(a/.421)**1.41+44*air(a,45,280)
x=.55*air(a,1270,5210)+.29*osc(f)+.21*osc(f*1.571)
x*=.75+.24*air(a,52,132)
mix('sparks',17.75,x*h,.217,-.31)
ring(17.967,1415,1.05,.23,-.32,'sparks',True)
for s,d,p,v,h in [(18.17,.46,-.32,.88,0),(19.13,.34,-.38,.91,1),(20.67,.44,.39,1.,0),
                  (25.705,.245,.39,.92,0),(26.69,.21,-.31,.96,1),(27.08,.30,-.37,1.23,1)]:
    slash(s,d,p,v,h)
for s,p,d in [(18.63,.28,True),(19.47,.34,False),(21.11,-.29,True),(25.95,-.34,True),(26.9,.29,False),(27.38,.31,False)]:
    clash(s,p,d)
a=t(.401)
vib=130+40*sine(9,a)*np.exp(-a*3)+81*sine(1.24,a)
x=osc(vib)+.55*osc(2.031*vib)+.24*osc(3.013*vib)+.48*air(a,187,1270)
mix('tiger',20.67,x*np.sin(np.pi*a/.401)**1.47,.33,.33)
for j,n in enumerate([69,74,76,81]): chim(22.10+.104*j,n,1.04,.36,-.22+.14*j)
a=t(.364)
x=(osc(297+630*(a/.364)**2)+.43*air(a,1040,2960))*np.sin(np.pi*a/.364)**.84
mix('sparks',26.50,x,.19,-.31)
gust(26.805,.51,.6,-.21,speed=1.62)
drum(27.38,1.15,.17,.897,'hit')
gong(27.38,1.31,.22,.29)
for s,n,v in [(26.9,78,.25),(27.38,74,.44),(27.46,81,.31),(27.543,86,.27)]:
    ring(s,hz(n),1.34,v,.21,'sparks',True)
for j in range(4):
    flip(27.84+j*.061,.43-j*.22,.68,.26-j*.047)
for j,n in enumerate([78,81,83,86,90]):
    chim(27.74+.062*j,n,.76,.26-j*.02,.51-j*.21)
for j,n in enumerate([74,78,81,86]):
    chim(28.36+.108*j,n,1.71,.41,-.31+j*.19)
# 灵气上升、带出宝物
gust(33.37,1.04,.72,.1,speed=1.67)
for j,n in enumerate([62,66,69,71,74,78,81,83,86,90]):
    chim(33.05+j*.077,n,.92,.27,-.41+j*.093)
chim(33.78,86,1.29,.54,.06)
for s,n,v in [(34.1,74,.48),(34.14,81,.43),(34.24,86,.36),(34.82,90,.29),(35.09,93,.22)]:
    chim(s,n,1.78,v,.19)
# 总线混响与动态留白
mixdown=np.zeros_like(g['bed'])
env=t(36)
duck=np.interp(env,[0,.20,.46,.91,1.36,36],[.31,.43,.49,.84,1,1])
for s in [.45,.77,1.95,3.12,3.65,4,4.97,6.03,6.32,7.42,8.02,8.7,9.86,10.39,10.62,11.06,11.65,12.2,
          15.72,16.86,17.75,18.17,18.63,19.47,19.72,20.67,21.11,21.55,22.10,22.95,25.4,25.95,26.5,26.9,27.38,27.74,
          28.36,29.67,30.95,32.06,32.59,33.78,34.1]:
    duck-=.148*np.exp(-((env-s)/.126)**2)
for s in [13.94,24.51]:
    duck-=.134*np.exp(-((env-s)/.51)**2)
for name,lvl,wet,dec in [('silk',.06,.47,1.56),('pipa',.051,.38,1.02),('bed',.028,.54,1.54),
                         ('bass',.055,.25,1.05),('flute',.057,.5,1.64),('drum',.068,.27,1.21),
                         ('bamboo',.045,.31,.87),('wind',.035,.39,1.25),('gem',.049,.52,1.61),
                         ('dice',.081,.23,.64),('hit',.091,.37,1.16),('paper',.059,.121,.47),
                         ('tiger',.088,.24,.87),('props',.086,.24,.71),('sparks',.057,.57,1.53)]:
    x=g[name]
    rms=(np.mean(x.reshape(2,-1,2400)**2,axis=(0,2)))**.5
    active=rms[rms>.05*rms.max()]
    x*=lvl/np.percentile(active,94 if len(active)>60 else 89)
    x=np.tanh(1.57*x)/1.57
    if name in ['silk','pipa','bed','bass','flute','drum','bamboo']: x*=duck
    mixdown+=x+wet*reverb(x,dec)
y=sig.sosfilt(sig.butter(2,[36,16150],btype='bandpass',fs=fs,output='sos'),mixdown,axis=-1)
y*=rise(env,.014)*tail(env,.4)**1.21
y=.874*np.tanh(1.73*y)
out=Path(__file__).resolve().parent/'work'/'mix.wav'
out.parent.mkdir(exist_ok=True)
out.parent.mkdir(exist_ok=True,parents=True)
wavfile.write(out,fs,np.rint(32767*y.T).astype('int16'))
print('RMS by second in dB',np.round(10*np.log10(np.mean(y.reshape(2,36,fs)**2,axis=(0,2))),1))
