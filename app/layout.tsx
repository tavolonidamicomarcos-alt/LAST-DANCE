import './globals.css'
import type {Metadata,Viewport} from 'next'
export const metadata:Metadata={title:'Zancada · Mis entrenamientos',description:'Diario personal de fuerza, carreras y caminatas',manifest:'/manifest.webmanifest',icons:'/favicon.svg'}
export const viewport:Viewport={width:'device-width',initialScale:1,viewportFit:'cover',interactiveWidget:'resizes-content',themeColor:[{media:'(prefers-color-scheme: light)',color:'#ffffff'},{media:'(prefers-color-scheme: dark)',color:'#13201c'}]}
export default function Layout({children}:{children:React.ReactNode}){return <html lang="es"><body>{children}</body></html>}
