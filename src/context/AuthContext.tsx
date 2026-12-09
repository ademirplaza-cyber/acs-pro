import { createContext,useContext } from 'react';
import type { User } from '../types';
type Context={
 user:User|null; isLoading:boolean; isAuthenticated:boolean;
 login:(email:string,password:string)=>Promise<boolean>;
 register:(name:string,email:string,password:string,extra?:{address?:string;cityState?:string})=>Promise<boolean>;
 logout:()=>void;refreshUser:()=>void;
};
export const AuthContext=createContext<Context|null>(null);
export const useAuth=()=>{ const value=useContext(AuthContext);if(!value)throw new Error('Sessão de homologação ausente');return value;};
