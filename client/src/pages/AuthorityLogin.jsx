import { useState } from 'react';
import { useDispatch,useSelector } from 'react-redux';
import { Link,Navigate,useLocation } from 'react-router-dom';
import { ShieldCheck,Eye,EyeOff,ArrowLeft } from 'lucide-react';
import { login,accessFor } from '../redux/slices/authSlice.js';
import Button from '../components/common/Button.jsx';

export default function AuthorityLogin() {
  const dispatch = useDispatch();
  const auth = useSelector(state => state.auth);
  const [visible,setVisible] = useState(false);
  const from=useLocation().state?.from;
  if (accessFor(auth) === 'allow') return <Navigate to={["/authority/cctv","/analytics","/livestock"].includes(from)?from:"/authority"} replace/>;
  const loading = accessFor(auth) === 'wait';
  const input = 'mt-2 block h-11 w-full rounded-lg border border-slate-300 bg-white px-3 font-normal';
  return <main className="grid min-h-dvh place-items-center bg-slate-100 px-4">
    <form className="w-full max-w-md space-y-5 rounded-2xl border border-slate-200 bg-white p-7 text-sm shadow-sm sm:p-10"
      onSubmit={e => {
        e.preventDefault();
        const form = e.currentTarget;
        dispatch(login(Object.fromEntries(new FormData(form))));
        form.elements.password.value = '';
      }}>
      <div className="flex items-center gap-2 font-bold text-indigo-700"><ShieldCheck/> PashuSafe AI</div>
      <div><h1 className="mb-2 text-2xl font-bold tracking-tight">Authority Portal</h1>
        <p className="text-slate-500">Sign in with your assigned officer account.</p></div>
      <label className="block font-medium">Email<input required className={input} type="email" autoComplete="username" name="email" maxLength={254}/></label>
      <div className="relative"><label className="font-medium">Password<input className={input+' pr-12'} required type={visible?'text':'password'} name="password" autoComplete="current-password"/></label>
        <button className="absolute right-3 bottom-3 text-slate-500" aria-label={visible?'Hide password':'Show password'} type="button" onClick={() => setVisible(!visible)}>{visible?<EyeOff size={18}/>:<Eye size={18}/>}</button>
      </div>
      {auth.error && <p role="alert" className="text-red-700">{auth.error}</p>}
      <Button disabled={loading} className="w-full" type="submit">{loading?'Checking access…':'Sign in'}</Button>
      <Link className="flex items-center justify-center gap-2 text-indigo-700" to="/"><ArrowLeft size={15}/> Return to public dashboard</Link>
    </form>
  </main>;
}
