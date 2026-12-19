import { useEffect } from 'react';
import { useDispatch,useSelector } from 'react-redux';
import { Navigate,Outlet,useLocation } from 'react-router-dom';
import { accessFor,restore } from '../redux/slices/authSlice.js';
import { authChannel } from '../services/authApi.js';

export function AuthoritySession() {
  const dispatch = useDispatch();
  useEffect(() => {
    const refresh = () => dispatch(restore());
    const timer = setTimeout(refresh,0);
    authChannel?.addEventListener('message',refresh);
    return () => {
      clearTimeout(timer);
      authChannel?.removeEventListener('message',refresh);
    };
  },[dispatch]);
  return <Outlet/>;
}

export default function ProtectedRoute() {
  const from=useLocation().pathname;
  const access = useSelector(state => accessFor(state.auth));
  if (access === 'wait') return <p className="p-6 text-sm">Checking officer access…</p>;
  return access === 'allow' ? <Outlet/> : <Navigate replace state={{from}} to="/authority/login"/>;
}
