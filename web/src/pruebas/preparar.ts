import { configure } from '@testing-library/dom';

// `findBy…` y `waitFor`: con 1 s, una prueba podía fallar solo porque el equipo estaba cargado
configure({ asyncUtilTimeout: 5_000 });
