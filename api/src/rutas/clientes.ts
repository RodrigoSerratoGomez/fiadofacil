import { cambioCliente, ERRORES, filtrosClientes, nuevoCliente } from '@fiadofacil/shared';
import { Router } from 'express';
import {
  crearCliente,
  editarCliente,
  listarClientes,
  verCuenta,
  verCuentaAlTerminar,
} from '../casos/clientes';
import type { PrismaClient } from '../generado/prisma/client';
import { leerId, validar } from './validar';

const idDe = (texto: string) => leerId(texto, ERRORES.NO_EXISTE.mensaje.cliente);

/** R-03 a R-06, bajo `/api/clientes`. */
export function clientes(db: PrismaClient): Router {
  const rutas = Router();

  rutas.get('/', async (req, res) => {
    res.json(await listarClientes(db, validar(filtrosClientes, req.query)));
  });

  rutas.post('/', async (req, res) => {
    res.status(201).json({ cliente: await crearCliente(db, validar(nuevoCliente, req.body)) });
  });

  rutas.get('/:id', async (req, res) => {
    const ver = req.query.esperar === '1' ? verCuentaAlTerminar : verCuenta;
    res.json(await ver(db, idDe(req.params.id)));
  });

  rutas.patch('/:id', async (req, res) => {
    const id = idDe(req.params.id);
    res.json({ cliente: await editarCliente(db, id, validar(cambioCliente, req.body)) });
  });

  return rutas;
}
