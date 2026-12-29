import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router';
import { MisClientes } from '../features/clientes/MisClientes';
import { CuentaCliente } from '../features/cuenta/CuentaCliente';
import { MisFiados } from '../features/fiados/MisFiados';
import { Inicio } from '../features/inicio/Inicio';
import { ProveedorAvisos } from './AvisosFlotantes';
import { Layout } from './Layout';
import { LimiteDeError } from './LimiteDeError';
import { NoEncontrada } from './NoEncontrada';
import { useFocoAlTitulo } from './useFocoAlTitulo';

function Rutas() {
  useFocoAlTitulo();
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Inicio />} />
        <Route path="clientes" element={<MisClientes />} />
        <Route path="clientes/:id" element={<CuentaCliente />} />
        <Route path="fiados" element={<MisFiados />} />
      </Route>
      <Route path="*" element={<NoEncontrada />} />
    </Routes>
  );
}

/** Un fallo se muestra enseguida, con «Reintentar»; también sin red, en vez de quedar en «Cargando…». */
const crearConsultas = () =>
  new QueryClient({
    defaultOptions: {
      queries: { retry: false, networkMode: 'always' },
      mutations: { networkMode: 'always' },
    },
  });

export function App() {
  const [consultas] = useState(crearConsultas);
  return (
    <LimiteDeError>
      <QueryClientProvider client={consultas}>
        <BrowserRouter>
          <ProveedorAvisos>
            <Rutas />
          </ProveedorAvisos>
        </BrowserRouter>
      </QueryClientProvider>
    </LimiteDeError>
  );
}
