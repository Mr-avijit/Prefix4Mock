const fs = require('fs');
const path = require('path');

function checkUtf8(buffer) {
  let i = 0;
  const len = buffer.length;
  while (i < len) {
    const b1 = buffer[i];
    if (b1 <= 0x7F) {
      i += 1;
    } else if (b1 >= 0xC2 && b1 <= 0xDF) {
      if (i + 1 >= len) return i;
      const b2 = buffer[i + 1];
      if (b2 < 0x80 || b2 > 0xBF) return i;
      i += 2;
    } else if (b1 >= 0xE0 && b1 <= 0xEF) {
      if (i + 2 >= len) return i;
      const b2 = buffer[i + 1];
      const b3 = buffer[i + 2];
      if (b2 < 0x80 || b2 > 0xBF) return i;
      if (b3 < 0x80 || b3 > 0xBF) return i;
      if (b1 === 0xE0 && b2 < 0xA0) return i;
      if (b1 === 0xED && b2 > 0x9F) return i;
      i += 3;
    } else if (b1 >= 0xF0 && b1 <= 0xF4) {
      if (i + 3 >= len) return i;
      const b2 = buffer[i + 1];
      const b3 = buffer[i + 2];
      const b4 = buffer[i + 3];
      if (b2 < 0x80 || b2 > 0xBF) return i;
      if (b3 < 0x80 || b3 > 0xBF) return i;
      if (b4 < 0x80 || b4 > 0xBF) return i;
      if (b1 === 0xF0 && b2 < 0x90) return i;
      if (b1 === 0xF4 && b2 > 0x8F) return i;
      i += 4;
    } else {
      return i;
    }
  }
  return -1;
}

const sourceExtensions = ['.ts', '.tsx', '.js', '.jsx', '.css', '.json', '.sql', '.mjs', '.cjs'];
const excludeDirs = ['node_modules', '.next', '.git'];

function scanDirectory(dir, results = []) {
  const list = fs.readdirSync(dir);
  for (const file of list) {
    const fullPath = path.join(dir, file);
    const stat = fs.statSync(fullPath);
    if (stat.isDirectory()) {
      if (excludeDirs.includes(file)) continue;
      scanDirectory(fullPath, results);
    } else if (stat.isFile()) {
      const ext = path.extname(file).toLowerCase();
      if (sourceExtensions.includes(ext)) {
        try {
          const buffer = fs.readFileSync(fullPath);
          const invalidIndex = checkUtf8(buffer);
          results.push({
            file: fullPath,
            valid: invalidIndex === -1,
            firstInvalidOffset: invalidIndex
          });
        } catch (e) {
          console.error(`Error reading ${fullPath}:`, e.message);
        }
      }
    }
  }
  return results;
}

const projectRoot = path.join(__dirname, '..');
console.log(`Scanning source files in: ${projectRoot}`);
const scanResults = scanDirectory(projectRoot);

const invalidFiles = scanResults.filter(r => !r.valid);

console.log('\n--- SCAN RESULTS ---');
console.log(`Total source files scanned: ${scanResults.length}`);
console.log(`Invalid files found: ${invalidFiles.length}`);

if (invalidFiles.length > 0) {
  console.log('\nInvalid UTF-8 Files:');
  invalidFiles.forEach(f => {
    console.log(`- ${f.file} (First invalid byte offset: ${f.firstInvalidOffset})`);
  });
  process.exit(1);
} else {
  console.log('\nAll source files are valid UTF-8! OK');
  process.exit(0);
}