import './globals.css';

export const metadata = {
  title: 'CRM Operacional | Gestão inteligente',
  description: 'Painel operacional de clientes, tarefas, processos e relacionamento.'
};

export default function RootLayout({ children }) {
  return <html lang="pt-BR"><body>{children}</body></html>;
}
