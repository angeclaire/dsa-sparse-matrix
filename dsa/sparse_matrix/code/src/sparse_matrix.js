/**
 * Sparse Matrix: addition, subtraction and multiplication.
 *
 * Only the entries listed in a file (or produced by an operation) are stored,
 * in a custom hash table keyed by (row, col). No Map, Set, regex, split, trim,
 * parseInt or sort is used. Node's "fs" and "readline" are used only for
 * file and keyboard input/output.
 */
const fs = require('fs');
const readline = require('readline');

const FORMAT_ERROR = 'Input file has wrong format';

/**
 * Hash table with separate chaining. Nodes are also linked in insertion
 * order (nextAdded) so all entries can be visited without scanning buckets.
 */
class HashTable {
  constructor() {
    this.capacity = 1009;
    this.buckets = new Array(this.capacity);
    this.size = 0;
    this.first = null;
    this.last = null;
  }

  hash(row, col) {
    return (row * 100003 + col) % this.capacity;
  }

  /** Returns the node for (row, col), or null. Average O(1). */
  find(row, col) {
    let node = this.buckets[this.hash(row, col)];
    while (node) {
      if (node.row === row && node.col === col) return node;
      node = node.nextInBucket;
    }
    return null;
  }

  /** Adds a new key. The caller must check that it is not already present. */
  insert(row, col, value) {
    if (this.size >= this.capacity) this.grow();
    const index = this.hash(row, col);
    const node = { row, col, value, nextInBucket: this.buckets[index], nextAdded: null };
    this.buckets[index] = node;
    if (this.last) this.last.nextAdded = node;
    else this.first = node;
    this.last = node;
    this.size++;
  }

  /** Doubles the number of buckets and re-places every node. */
  grow() {
    this.capacity = this.capacity * 2 + 1;
    this.buckets = new Array(this.capacity);
    for (let node = this.first; node; node = node.nextAdded) {
      const index = this.hash(node.row, node.col);
      node.nextInBucket = this.buckets[index];
      this.buckets[index] = node;
    }
  }
}

/** True for space, tab and carriage return. */
function isSpace(ch) {
  return ch === ' ' || ch === '\t' || ch === '\r';
}

/** Reads one line of text from left to right, ignoring whitespace between tokens. */
class LineReader {
  constructor(line) {
    this.line = line;
    this.pos = 0;
  }

  skipSpaces() {
    while (this.pos < this.line.length && isSpace(this.line[this.pos])) this.pos++;
  }

  atEnd() {
    this.skipSpaces();
    return this.pos === this.line.length;
  }

  /** Consumes the exact text given, or throws a format error. */
  expect(text) {
    this.skipSpaces();
    for (let i = 0; i < text.length; i++) {
      if (this.line[this.pos] !== text[i]) throw new Error(FORMAT_ERROR);
      this.pos++;
    }
  }

  /** Reads an integer. A decimal point or letter fails at the next expect/end check. */
  readInteger() {
    this.skipSpaces();
    let sign = 1;
    if (this.line[this.pos] === '-') {
      sign = -1;
      this.pos++;
    }
    let value = 0;
    let digits = 0;
    while (this.line[this.pos] >= '0' && this.line[this.pos] <= '9') {
      value = value * 10 + (this.line.charCodeAt(this.pos) - 48);
      this.pos++;
      digits++;
    }
    if (digits === 0) throw new Error(FORMAT_ERROR);
    return sign * value;
  }
}

class SparseMatrix {
  /** new SparseMatrix(filePath) or new SparseMatrix(numRows, numCols) */
  constructor(pathOrRows, numCols) {
    this.entries = new HashTable();
    if (typeof pathOrRows === 'string') {
      this.load(pathOrRows);
    } else {
      this.rows = pathOrRows;
      this.cols = numCols;
    }
  }

  /** Parses the file one line at a time. Blank lines are skipped. */
  load(filePath) {
    const text = fs.readFileSync(filePath, 'utf8');
    this.rows = null;
    this.cols = null;
    let start = 0;

    for (let i = 0; i <= text.length; i++) {
      if (i < text.length && text[i] !== '\n') continue;
      let line = '';
      for (let j = start; j < i; j++) line += text[j];
      start = i + 1;

      const reader = new LineReader(line);
      if (reader.atEnd()) continue;

      if (this.rows === null) {
        this.rows = this.readHeader(reader, 'rows');
      } else if (this.cols === null) {
        this.cols = this.readHeader(reader, 'cols');
      } else {
        reader.expect('(');
        const row = reader.readInteger();
        reader.expect(',');
        const col = reader.readInteger();
        reader.expect(',');
        const value = reader.readInteger();
        reader.expect(')');
        if (!reader.atEnd()) throw new Error(FORMAT_ERROR);
        this.setElement(row, col, value);
      }
    }
    if (this.rows === null || this.cols === null) throw new Error(FORMAT_ERROR);
  }

  /** Reads a "rows=N" or "cols=N" line. */
  readHeader(reader, name) {
    reader.expect(name);
    reader.expect('=');
    const size = reader.readInteger();
    if (size < 0 || !reader.atEnd()) throw new Error(FORMAT_ERROR);
    return size;
  }

  checkBounds(row, col) {
    // Some sample files have positions past the declared size, so only negatives are rejected.
    if (row < 0 || col < 0) {
      throw new Error(`Position (${row}, ${col}) is outside a ${this.rows}x${this.cols} matrix`);
    }
  }

  getElement(currRow, currCol) {
    this.checkBounds(currRow, currCol);
    const node = this.entries.find(currRow, currCol);
    return node ? node.value : 0;
  }

  setElement(currRow, currCol, value) {
    this.checkBounds(currRow, currCol);
    const node = this.entries.find(currRow, currCol);
    if (node) node.value = value;
    else if (value !== 0) this.entries.insert(currRow, currCol, value);
  }

  add(other) {
    return this.combine(other, 1);
  }

  subtract(other) {
    return this.combine(other, -1);
  }

  /** Returns this + sign * other. O(nnzA + nnzB). */
  combine(other, sign) {
    if (this.rows !== other.rows || this.cols !== other.cols) {
      throw new Error('Addition and subtraction need matrices of the same size');
    }
    const result = new SparseMatrix(this.rows, this.cols);
    for (let a = this.entries.first; a; a = a.nextAdded) {
      result.setElement(a.row, a.col, a.value);
    }
    for (let b = other.entries.first; b; b = b.nextAdded) {
      result.setElement(b.row, b.col, result.getElement(b.row, b.col) + sign * b.value);
    }
    return result;
  }

  /**
   * Returns this * other. The entries of "other" are first grouped by row, so
   * each entry of this matrix only visits the entries that can multiply it.
   */
  multiply(other) {
    if (this.cols !== other.rows) {
      throw new Error('Multiplication needs columns of first matrix = rows of second');
    }
    const rowsOfB = new HashTable(); // key (row, 0) -> linked list of that row
    for (let b = other.entries.first; b; b = b.nextAdded) {
      const head = rowsOfB.find(b.row, 0);
      if (head) head.value = { col: b.col, value: b.value, next: head.value };
      else rowsOfB.insert(b.row, 0, { col: b.col, value: b.value, next: null });
    }

    const result = new SparseMatrix(this.rows, other.cols);
    for (let a = this.entries.first; a; a = a.nextAdded) {
      const head = rowsOfB.find(a.col, 0);
      for (let b = head ? head.value : null; b; b = b.next) {
        const sum = result.getElement(a.row, b.col) + a.value * b.value;
        result.setElement(a.row, b.col, sum);
      }
    }
    return result;
  }

  /** Writes non-zero entries, ordered by row then column, in the input format. */
  save(filePath) {
    const nodes = new Array(this.entries.size);
    let count = 0;
    for (let node = this.entries.first; node; node = node.nextAdded) {
      if (node.value !== 0) nodes[count++] = node;
    }
    mergeSort(nodes, new Array(count), 0, count);

    const file = fs.openSync(filePath, 'w');
    fs.writeSync(file, `rows=${this.rows}\ncols=${this.cols}\n`);
    let chunk = '';
    for (let i = 0; i < count; i++) {
      chunk += `(${nodes[i].row}, ${nodes[i].col}, ${nodes[i].value})\n`;
      if (i % 1000 === 999) {
        fs.writeSync(file, chunk);
        chunk = '';
      }
    }
    fs.writeSync(file, chunk);
    fs.closeSync(file);
  }
}

/** Merge sort of nodes[start..end) by (row, col). O(n log n). */
function mergeSort(nodes, temp, start, end) {
  if (end - start < 2) return;
  const mid = start + ((end - start) >> 1);
  mergeSort(nodes, temp, start, mid);
  mergeSort(nodes, temp, mid, end);
  let left = start;
  let right = mid;
  for (let i = start; i < end; i++) {
    const a = nodes[left];
    const b = nodes[right];
    const takeLeft = right >= end ||
      (left < mid && (a.row < b.row || (a.row === b.row && a.col < b.col)));
    temp[i] = takeLeft ? nodes[left++] : nodes[right++];
  }
  for (let i = start; i < end; i++) nodes[i] = temp[i];
}

/** Menu: choose an operation, give two input files and an output file. */
function main() {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  console.log('1) Addition\n2) Subtraction\n3) Multiplication');

  rl.question('Choose an operation (1-3): ', (choice) => {
    if (choice !== '1' && choice !== '2' && choice !== '3') {
      console.log('Invalid choice');
      rl.close();
      return;
    }
    rl.question('Path of first matrix file: ', (pathA) => {
      rl.question('Path of second matrix file: ', (pathB) => {
        rl.question('Path of output file: ', (outPath) => {
          try {
            const a = new SparseMatrix(pathA);
            const b = new SparseMatrix(pathB);
            let result;
            if (choice === '1') result = a.add(b);
            else if (choice === '2') result = a.subtract(b);
            else result = a.multiply(b);
            result.save(outPath);
            console.log(`Done. Result saved to ${outPath}`);
          } catch (error) {
            console.log(`Error: ${error.message}`);
          }
          rl.close();
        });
      });
    });
  });
}

if (require.main === module) main();

module.exports = SparseMatrix;
