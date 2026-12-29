import { BrowserRouter, Route, Routes } from 'react-router';
import { MisClientes } from '../features/clientes/MisClientes';
import { CuentaCliente } from '../features/cuenta/CuentaCliente';
import { MisFiados } from '../features/fiados/MisFiados';
import { Inicio } from '../features/inicio/Inicio';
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

export function App() {
  return (
    <LimiteDeError>
      <BrowserRouter>
        <Rutas />
      </BrowserRouter>
    </LimiteDeError>
  );
}
