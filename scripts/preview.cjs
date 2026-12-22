const esbuild=require(process.cwd()+"/node_modules/esbuild")
esbuild.build({stdin:{contents:`
import Organizer from './app/app/organizer/page';import {createRoot} from 'react-dom/client';
import './app/brand.css';import Login from './app/login/page';import Home from './app/page';import Settings from './app/app/settings/page';import WorkerForm from "./components/WorkerForm";
import {AppShell} from './components/shell/AppShell';
import {WorkerHome} from './components/WorkerHome';
import {useAppStore} from './store/useAppStore';
import {buildSeedTasks} from './lib/seed';
document.title="Kaarya AI | Local preview";
const applyTheme=({theme})=>{
 document.documentElement.classList.toggle("dark",theme==="dark");
 document.documentElement.style.colorScheme=theme;
};
useAppStore.setState({theme:localStorage.getItem("karya-display-theme")==="dark"?"dark":"light"});
applyTheme(useAppStore.getState());
useAppStore.subscribe(applyTheme);
const profile=JSON.parse(localStorage.saved||"null")||{profession:localStorage.role||'Doctor',language:"English",input:"Type a note",guidance:"Guide me step by step"};
useAppStore.setState({tasks:buildSeedTasks(),booted:true,hydratedImages:true});
if(location.pathname==='/login') Login({searchParams:Promise.resolve(Object.fromEntries(new URLSearchParams(location.search)))}).then(view=>createRoot(document.getElementById("root")).render(view));else if(location.pathname==='/') Home().then(view=>createRoot(document.getElementById("root")).render(view));else if(!localStorage.saved&&location.pathname!=="/setup")location.replace("/setup");else if(location.pathname==="/setup"||location.pathname==="/app/profile")WorkerForm({editing:location.pathname==="/app/profile"}).then(form=>createRoot(document.getElementById("root")).render(form));else createRoot(document.querySelector('#root')).render(<AppShell id="test" name={profile.displayName||"Riya"} profile={profile} reviewer={false}>{location.pathname==="/app/organizer"?<Organizer/>:location.pathname==="/app/settings"?<Settings/>:<WorkerHome name={profile.displayName||"Riya"} profile={profile}/>}</AppShell>)
`,resolveDir:process.cwd(),loader:"tsx"},jsx:"automatic",external:["/fieldwork.webp"],bundle:true,outfile:"../studio.js",define:{"process.env.GOOGLE_CLIENT_ID":"undefined","process.env.NODE_ENV":'"production"'},plugins:[{name:"router",setup(b){b.onResolve({filter:/^(next\/(link|navigation|cache|script)|\.\.\/lib\/storage|@vercel\/blob|@\/lib\/(account|worker-profile))$/},args=>({path:args.path,namespace:"fake"}));b.onLoad({filter:/.*/,namespace:"fake"},()=>({contents:'export default "a";export const redirect=url=>location.href=url;export const revalidatePath=()=>{};export const currentWorker=async()=>location.pathname==="/login"?null:({id:"fixture",name:"Riya"});export const profileFor=async()=>location.pathname==="/setup"?null:JSON.parse(localStorage.saved||"null");export function put(path,data){localStorage.saved=data;localStorage.role=JSON.parse(data).profession;}export const useRouter=()=>({push:url=>location.href=url}); export const usePathname=()=>location.pathname;'}))}}]})
