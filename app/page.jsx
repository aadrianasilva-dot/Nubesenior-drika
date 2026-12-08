'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity, ArrowDownRight, ArrowUpRight, Bell, BriefcaseBusiness, Building2,
  CalendarDays, Check, CheckCircle2, ChevronDown, CircleHelp, Clock3, Command,
  FileText, Filter, LayoutDashboard, LogOut, Menu, Plus, RefreshCw, Search,
  Settings, ShieldCheck, UserRound, Users, X, ListTodo, Landmark
} from 'lucide-react';

const NAV = [
  { id: 'overview', label: 'Visão geral', icon: LayoutDashboard },
  { id: 'clients', label: 'Clientes', icon: Users },
  { id: 'tasks', label: 'Tarefas', icon: ListTodo },
  { id: 'processes', label: 'Processos', icon: FileText },
  { id: 'activities', label: 'Atividades', icon: Activity },
  { id: 'institutions', label: 'Instituições', icon: Landmark },
  { id: 'settings', label: 'Configurações', icon: Settings },
];

const TABLES = {
  clients: { table: 'crm_clients', title: 'Clientes', singular: 'cliente', fields: [
    ['name','Nome completo','text',true], ['document','CPF / CNPJ','text'], ['phone','Telefone / WhatsApp','text'],
    ['email','E-mail','email'], ['institution','Instituição','text'], ['status','Status','select',false,['novo','em_andamento','aguardando','finalizado','arquivado']], ['notes','Observações','textarea']
  ], columns: [['name','Cliente'],['phone','Contato'],['institution','Instituição'],['status','Status']] },
  tasks: { table: 'crm_tasks', title: 'Tarefas', singular: 'tarefa', fields: [
    ['title','Título','text',���q�^