import assert from 'node:assert/strict';
import { test } from 'node:test';
import { booksToMerge, packBackup, unpackBackup } from '../src/domain/backup.ts';
import * as B from '../src/domain/books.ts';
import * as J from '../src/domain/joint.ts';
import { groupWorks, sameWork } from '../src/domain/works.ts';
import * as C from '../src/domain/compare.ts';
import { cropRect } from '../src/domain/crop.ts';
import { strToU8, zipSync } from 'fflate';

const T = new Date(2026, 11, 28, 21, 30).getTime();
const fields = { title: 'Rayuela', author: 'Julio Cortázar', genre: 'Novela', publisher: 'Sudamericana', totalPages: 300 };
const make = (status: any = 'inventario') => B.createBook(fields, status, null, T);

test('fecha con el formato pedido, ida y vuelta', () => {
  assert.equal(B.formatDateTime(T), '28/12/2026 - 21:30');
  assert.equal(B.parseDateTime('28/12/2026 - 21:30'), T);
  assert.equal(B.parseDateTime('28/12/2026 21:30'), T);
  for (const bad of ['31/02/2026', '12-12-2026', '10/10/2026 25:00', 'hola']) assert.equal(B.parseDateTime(bad), null);
});

test('crear registra el movimiento inicial en cada sección', () => {
  for (const s of B.STATUSES) {
    const { book, movement } = make(s);
    assert.deepEqual([movement?.from, movement?.to, movement?.at], [null, s, T]);
    assert.equal(book.startedAt, s === 'leyendo' ? T : null);
    assert.equal(book.finishedAt, s === 'leido' ? T : null);
  }
});

test('empezar, avanzar y terminar', () => {
  const reading = B.moveBook(make().book, 'leyendo', T + 1);
  assert.equal(reading.book.startedAt, T + 1);
  const half = B.setCurrentPage(reading.book, 150, T + 2);
  assert.equal(half.book.status, 'leyendo');
  assert.equal(half.movement, null);
  const end = B.setCurrentPage(half.book, 300, T + 3);
  assert.equal(end.book.status, 'leido');
  assert.equal(end.book.finishedAt, T + 3);
  assert.equal(end.book.startedAt, T + 1);
  assert.equal(end.movement?.to, 'leido');
  assert.throws(() => B.setCurrentPage(reading.book, 301, T));
  assert.throws(() => B.setCurrentPage(reading.book, -1, T));
});

test('pausar conserva el avance y releer parte de cero', () => {
  let b = B.setCurrentPage(B.moveBook(make().book, 'leyendo', T).book, 90, T).book;
  b = B.moveBook(b, 'inventario', T + 5).book;
  b = B.moveBook(b, 'leyendo', T + 9).book;
  assert.deepEqual([b.currentPage, b.startedAt], [90, T]);
  b = { ...B.moveBook(b, 'leido', T + 10).book, rating: 4.5 };
  b = B.moveBook(b, 'leyendo', T + 20).book;
  assert.deepEqual([b.currentPage, b.startedAt, b.finishedAt, b.rating], [0, T + 20, null, 4.5]);
});

test('porcentaje', () => {
  assert.equal(B.formatPercent(150, 300), '50 %');
  assert.equal(B.formatPercent(100, 300), '33,3 %');
  assert.equal(B.formatPercent(9999, 10000), '99,9 %');
  assert.equal(B.formatPercent(300, 300), '100 %');
});

test('calificación de 0 a 5 en medias estrellas', () => {
  for (const ok of [0, 0.5, 3.5, 5]) assert.ok(B.isValidRating(ok));
  for (const bad of [-0.5, 5.5, 3.2, NaN, null, '4']) assert.ok(!B.isValidRating(bad));
});

test('validación del formulario', () => {
  const v = { title: 'a', author: 'b', genre: '', publisher: '', totalPages: '10', startedAt: '', finishedAt: '' };
  const ctx = { book: null, status: 'inventario' as const };
  assert.deepEqual(B.validateForm(v, ctx), {});
  assert.ok(B.validateForm({ ...v, title: '  ' }, ctx).title);
  assert.ok(B.validateForm({ ...v, author: '' }, ctx).author);
  for (const p of ['', '0', '-3', '2.5', 'abc']) assert.ok(B.validateForm({ ...v, totalPages: p }, ctx).totalPages);
  const reading = { ...make('leyendo').book, currentPage: 150 };
  assert.ok(B.validateForm({ ...v, totalPages: '150' }, { book: reading, status: 'leyendo' }).totalPages);
  assert.ok(B.validateForm({ ...v, startedAt: '10/10/2026', finishedAt: '09/10/2026' }, { book: null, status: 'leido' }).finishedAt);
});

test('editar el total de un libro leído lo mantiene al 100 %', () => {
  const read = make('leido').book;
  const e = B.editBook(read, { ...fields, totalPages: 320 }, { coverFile: null, startedAt: null, finishedAt: T }, T);
  assert.equal(e.currentPage, 320);
});

test('resumen y búsqueda sin tildes', () => {
  const books = [make().book, make('deseado').book, { ...make('leyendo').book, currentPage: 40 }, make('leido').book];
  assert.deepEqual(B.summarize(books), { owned: 3, read: 1, pages: 340 });
  assert.equal(B.filterBooks(books, 'inventario', 'cortazar rayu').length, 3);
  assert.equal(B.filterBooks(books, 'inventario', 'novela', ['NOVELA']).length, 3);
  assert.equal(B.filterBooks(books, 'inventario', 'borges').length, 0);
  assert.equal(B.filterBooks(books, 'inventario').length, B.summarize(books).owned);
  assert.equal(B.filterBooks(books, 'leyendo').length, 1);
  assert.deepEqual(books.map(B.stateLabel), ['Sin empezar', 'Sin empezar', 'Leyendo · 13,3 %', 'Leído']);
  assert.equal(B.stateLabel(B.moveBook(books[2], 'inventario', T).book), 'En pausa · 13,3 %');
  assert.equal(B.formatNumber(1234567), '1.234.567');
});

test('recorte 2:3 centrado y siempre dentro de la imagen', () => {
  assert.deepEqual(cropRect(3000, 1500), { originX: 1000, originY: 0, width: 1000, height: 1500 });
  assert.deepEqual(cropRect(1000, 3000), { originX: 0, originY: 750, width: 1000, height: 1500 });
  for (let i = 0; i < 3000; i++) {
    const w = 1 + Math.floor(Math.random() * 4000), h = 1 + Math.floor(Math.random() * 4000);
    const r = cropRect(w, h, { zoom: Math.random() * 6, centerX: Math.random() * 2 - 0.5, centerY: Math.random() * 2 - 0.5 });
    assert.ok(r.originX >= 0 && r.originY >= 0 && r.originX + r.width <= w && r.originY + r.height <= h);
    if (r.width > 200) assert.ok(Math.abs(r.width / r.height - 2 / 3) < 0.01);
  }
});

test('respaldo: ida y vuelta con imágenes', () => {
  const a = make('leido');
  const book = { ...a.book, coverFile: 'abc-1.jpg', rating: 3.5, review: 'Ñandú "genial" 📚\nlínea 2' };
  const covers = new Map([['abc-1.jpg', new Uint8Array([255, 216, 1, 2, 3])]]);
  const out = unpackBackup(packBackup({ exportedAt: T, books: [book], movements: [a.movement!], goals: [{ year: 2027, target: 24 }], covers }));
  assert.deepEqual(out.books, [book]);
  assert.deepEqual(out.goals, [{ year: 2027, target: 24 }]);
  assert.deepEqual(out.movements, [a.movement]);
  assert.deepEqual([...out.covers.get('abc-1.jpg')!], [255, 216, 1, 2, 3]);
});

test('respaldo: rechaza archivos ajenos, dañados o de versiones futuras', () => {
  const zip = (d: unknown) => zipSync({ 'biblioteca.json': strToU8(JSON.stringify(d)) });
  assert.throws(() => unpackBackup(new Uint8Array([1, 2, 3])), /no es un respaldo/);
  assert.throws(() => unpackBackup(zip({ app: 'otra', version: 1, books: [] })), /no es un respaldo/);
  assert.throws(() => unpackBackup(zip({ app: 'mi-biblioteca', version: 9, books: [] })), /más nueva/);
  assert.throws(() => unpackBackup(zip({ app: 'mi-biblioteca', version: 1, books: [{ id: 'x' }] })), /dañados/);
  const evil = { ...make().book, coverFile: '../../evil.jpg' };
  assert.equal(unpackBackup(zip({ app: 'mi-biblioteca', version: 1, books: [evil] })).books[0].coverFile, null);
});

test('combinar solo trae lo nuevo o más reciente', () => {
  const mine = make().book, other = make().book;
  assert.deepEqual(booksToMerge([mine], [mine, other]).map((b) => b.id), [other.id]);
  assert.equal(booksToMerge([mine], [{ ...mine, updatedAt: T + 1 }]).length, 1);
});

test('comparación entre dos personas', () => {
  const read = (title: string, author: string, pages: number, at: number, rating: number | null, genre = 'Novela') =>
    ({ ...B.createBook({ title, author, genre, publisher: '', totalPages: pages }, 'leido', null, at).book, rating });
  const nov = new Date(2026, 10, 5).getTime();
  const mine = [read('Rayuela', 'Julio Cortázar', 600, T, 4), read('Otro', 'X', 100, nov, 3), make('leyendo').book, make('deseado').book];
  const theirs = [read('RAYUELA ', 'Julio Cortazar', 600, nov, 5, 'novela'), read('Física', 'Y', 50, T, null, 'Ciencia')];
  const s = C.personStats(mine);
  assert.deepEqual([s.owned, s.read, s.pages, s.wanted, s.reading.length, s.average], [3, 2, 700, 1, 1, 3.5]);
  assert.equal(J.distinctTitles(J.jointCopies(mine, theirs)), 3); // "Rayuela" está leída dos veces y también en Leyendo
  assert.deepEqual(C.byMonth(mine, theirs, 'pages', T, 2).map((m) => [m.label, m.mine, m.theirs]), [['nov', 100, 600], ['dic', 600, 50]]);
  assert.deepEqual(C.topGenres(mine, theirs)[0], { genre: 'Novela', mine: 2, theirs: 1 });
  assert.deepEqual(C.readByBoth(mine, theirs).map((x) => [x.mine.rating, x.theirs.rating]), [[4, 5]]);
});

const book = (title: string, author = 'Autor Uno', extra: object = {}) =>
  ({ ...B.createBook({ ...fields, title, author }, 'inventario', null, T).book, ...extra });

test('reconoce la misma obra con títulos parecidos y separa las distintas', () => {
  const same: [string, string, string?, string?][] = [
    ['El fantasma de Canterville y otro relatos', 'El fantasma de Canterville y otro cuentos', 'Oscar Wilde', 'O. Wilde'],
    ['El fantasma de Canterville', 'El fantasma de Canterville y otras historias', 'Oscar Wilde', 'oscar wilde'],
    ['Cien años de soledad', 'Cien Anos de Soledad. Edición conmemorativa', 'Gabriel García Márquez', 'García Márquez'],
    ['El señor de los anillos', 'Señor de los Anillos (Bolsillo)', 'J.R.R. Tolkien', 'Tolkien'],
    ['Frankenstein', 'Frankestein', 'Mary Shelley', 'Shelley'],
  ];
  const different: [string, string, string?, string?][] = [
    ['Harry Potter y la piedra filosofal', 'Harry Potter y la cámara secreta', 'Rowling', 'Rowling'],
    ['Fundación', 'Fundación e Imperio', 'Asimov', 'Asimov'],
    ['Física 1', 'Física 2', 'Serway', 'Serway'],
    ['Historia (tomo 1)', 'Historia (tomo 2)'], ['Cálculo I', 'Cálculo II'],
    ['El señor de los anillos: Las dos torres', 'El señor de los anillos: El retorno del rey', 'Tolkien', 'Tolkien'],
    ['Poemas', 'Poemas', 'Gabriela Mistral', 'Pablo Neruda'], ['Cuentos', 'Cuentos y otros relatos', 'Poe', 'Wilde'],
    ['Otra vuelta de tuerca', 'Otras voces', 'James', 'James'],
  ];
  for (const [a, b, x, y] of same) assert.ok(sameWork(book(a, x), book(b, y)), `${a} = ${b}`);
  for (const [a, b, x, y] of different) assert.ok(!sameWork(book(a, x), book(b, y)), `${a} != ${b}`);
  assert.deepEqual(groupWorks([book('A B'), book('C'), book('a b')], (b) => b).map((g) => g.length), [2, 1]);
  const many = Array.from({ length: 3000 }, (_, i) => book(`Título largo número ${i} de la serie`, `Autor ${i % 50}`));
  const start = Date.now();
  assert.equal(groupWorks(many, (b) => b).length, 3000);
  assert.ok(Date.now() - start < 3000);
});

test('géneros múltiples', () => {
  assert.deepEqual(B.splitGenres('Novela, terror; Terror\nGótico'), ['Novela', 'terror', 'Gótico']);
  assert.equal(B.splitGenres('a,b,c,d,e,f').length, 5);
  assert.equal(B.joinGenres(['Novela', '', ' Terror ']), 'Novela, Terror');
  const list = [book('1', 'x', { genre: 'Novela, Terror' }), book('2', 'x', { genre: 'Novela' }), book('3', 'x', { genre: 'Terror' })];
  assert.equal(B.filterBooks(list, 'inventario', '', ['novela', 'terror']).length, 1);
  assert.equal(B.filterBooks(list, 'inventario', '', ['novela', 'terror'], 'any').length, 3);
  assert.deepEqual(B.genresOf(list), ['Novela', 'Terror']);
});

test('orden', () => {
  const list = [book('Ñandú', 'B', { createdAt: 3, rating: 2 }), book('árbol', 'C', { createdAt: 1 }), book('Zorro', 'A', { createdAt: 2, rating: 5 })];
  const order = (k: B.SortKey) => B.sortBooks(list, k).map((b) => b.title[0]).join('');
  assert.equal(order('title'), 'áÑZ');
  assert.equal(order('author'), 'ZÑá');
  assert.equal(order('recent'), 'ÑZá');
  assert.equal(order('oldest'), 'áZÑ');
  assert.equal(order('rating'), 'ZÑá');
});

test('libros ajenos y compartidos', () => {
  const read = { status: 'leido', currentPage: 300, finishedAt: T };
  const hers = book('De Ana'), both = book('De ambos'), alone = book('Solo de Ana');
  const mine = [book('Mío'), book('De Ana', 'x', { ...read, ownership: 'ajeno', sourceId: hers.id }), book('De ambos', 'x', { ownership: 'compartido', sourceId: both.id }),
    book('Biblioteca pública', 'x', { ...read, ownership: 'ajeno' })];
  const theirs = [hers, both, alone];
  assert.deepEqual(B.summarize(mine), { owned: 2, read: 2, pages: 600 });
  assert.equal(B.filterBooks(mine, 'inventario').length, 2);
  assert.equal(B.filterBooks(mine, 'leido').length, 2);
  const copies = J.jointCopies(mine, theirs);
  assert.deepEqual(copies.map((c) => [J.bookOf(c).title, c.owner]).sort(), [['De Ana', 'theirs'], ['De ambos', 'both'], ['Mío', 'mine'], ['Solo de Ana', 'theirs']]);
  // Visto desde el otro lado, el inventario conjunto es el mismo.
  assert.equal(J.jointCopies(theirs, mine).length, 4);
  // Si se quita el vínculo, lo ajeno deja de contarse y lo compartido queda.
  assert.equal(J.jointCopies(mine, []).length, 2);
  assert.equal(B.moveBook(mine[1], 'inventario', T).book.ownership, 'propio');
  assert.equal(B.readInYear(mine, 2026), 2);
  assert.equal(B.readInYear(mine, 2027), 0);
});

test('conteo por autor y editorial', () => {
  const mine = [book('a', 'J.R.R. Tolkien'), book('b', 'J. R. R. Tolkien', { publisher: '' }), book('c', 'Borges', { ownership: 'ajeno', status: 'leido' })];
  const theirs = [book('d', 'Borges')];
  const own = J.countBy('author', J.copiesOf(mine.filter((b) => B.belongsTo(b, 'inventario')), 'mine'), mine);
  assert.deepEqual(own.map((r) => [r.label, r.owned, r.read]), [['J.R.R. Tolkien', 2, 0], ['Borges', 0, 1]]);
  const joint = J.countBy('author', J.jointCopies(mine, theirs), [...mine, ...theirs]);
  assert.deepEqual(joint.map((r) => [r.key, r.owned, r.mine, r.theirs, r.read]), [['jrrtolkien', 2, 2, 0, 0], ['borges', 1, 0, 1, 1]]);
  assert.equal(J.countBy('publisher', J.jointCopies(mine, theirs), []).at(-1)?.label, 'Sin editorial');
});

test('páginas restantes', () => {
  assert.equal(B.pageText(130, 282), 'Página 130 de 282 - 152 restantes');
  assert.equal(B.pageText(281, 282), 'Página 281 de 282 - 1 restante');
  assert.equal(B.pageText(1282, 1282), 'Página 1.282 de 1.282');
});
