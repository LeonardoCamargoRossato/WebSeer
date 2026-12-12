import SettingsMenu from './SettingsMenu';
import {GoogleAvatar,useAuth} from '../../auth/AuthContext';
import {AUTHOR_NAME,PORTFOLIO_URL} from '../../config/author';
import {useState} from 'react';
import {useI18n} from '../../i18n';
export type Page='home'|'corpus'|'taxonomyLab'|'dashboard'|'compare'|'wordTree'|'phraseNet'|'frequencies'|'wordCloud'|'history'|'examples'|'applicationGuide'|'animatedHistogram'|'login'|'videoStudio'|'publishingSchedule'|'videoLibrary';
export default function AppHeader({page,setPage}:{page:Page;setPage:(p:Page)=>void}){
 const {profile}=useAuth();
 const {t,locale}=useI18n();const en=locale==='en-US';const [open,setOpen]=useState(false),[tools,setTools]=useState(false),[histogram,setHistogram]=useState(false);
 const analyses:[Page,string][]=[['dashboard',en?'Data dashboard':'Dashboard de dados'],['compare',t.nav.compare],['wordTree',t.nav.wordTree],['phraseNet',t.nav.phraseNet],['frequencies',t.nav.frequencies],['wordCloud',t.nav.wordCloud]];
 const histogramPages:Page[]=['animatedHistogram','publishingSchedule','videoLibrary','videoStudio'];
 const go=(next:Page)=>{setPage(next);setOpen(false);setTools(false);setHistogram(false)};
 return <header className="appHeader"><div className="headerInner"><div className="brandIdentity"><button className="brand" onClick={()=>go('home')}><strong>{t.brand.name}</strong><span>{t.brand.tagline}</span></button><a className="brandAuthor" href={PORTFOLIO_URL} target="_blank" rel="noopener noreferrer"><span aria-hidden="true">@</span>{AUTHOR_NAME}</a></div><div className={`headerRight ${open?'open':''}`}><nav aria-label={en?'Main navigation':'Navegação principal'}>
 <button className={page==='home'?'active':''} onClick={()=>go('home')}>{t.nav.home}</button>
 <button className={page==='corpus'?'active':''} onClick={()=>go('corpus')}>{en?'Document Corpus':'Corpus do Documento'}</button>
 <button className={page==='taxonomyLab'?'active taxonomyNav':''} onClick={()=>go('taxonomyLab')}>Taxonomy Lab</button>
 <div className="analysisMenu"><button className={analyses.some(([key])=>key===page)||histogramPages.includes(page)?'active':''} aria-expanded={tools} onClick={()=>setTools(v=>!v)}>{en?'Analysis Tools':'Ferramentas de Análise'} ▾</button>{tools&&<div className="analysisPopover">{analyses.map(([key,label])=><button key={key} onClick={()=>go(key)}>{label}</button>)}<div className="analysisSubmenu"><button className={histogramPages.includes(page)?'active':''} aria-expanded={histogram} onClick={()=>setHistogram(value=>!value)}>{en?'Animated Histogram':'Histograma Animado'} <span>▸</span></button>{histogram&&<div className="histogramPopover"><button onClick={()=>go('animatedHistogram')}>{en?'Main tool':'Ferramenta principal'}</button><button onClick={()=>go('publishingSchedule')}>{en?'Publishing Schedule':'Agenda de Publicação'}</button><button onClick={()=>go('videoLibrary')}>{en?'Video Library':'Biblioteca de Vídeos'}</button></div>}</div></div>}</div>
 <button className={page==='history'?'active':''} onClick={()=>go('history')}>{t.nav.history}</button><button className={(page==='examples'||page==='applicationGuide')?'active':''} onClick={()=>go('examples')}>{en?'Application Examples':'Exemplos de Aplicação'}</button>
 </nav><button className="profileButton" onClick={()=>go('login')}>{profile?<><GoogleAvatar profile={profile}/><span>{profile.name}</span></>:<span>{en?'Sign in':'Entrar'}</span>}</button></div><div className="headerUtilities"><SettingsMenu navigationOpen={open} page={page} onOpen={()=>{setOpen(false);setTools(false);setHistogram(false)}}/><button className="menuToggle" aria-label="Menu" aria-expanded={open} onClick={()=>setOpen(v=>!v)}>☰</button></div></div></header>;
}
