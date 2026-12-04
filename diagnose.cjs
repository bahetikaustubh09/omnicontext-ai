const fs = require('fs');

const content = fs.readFileSync('sidepanel.js', 'utf8');
const lines = content.split('\n');

console.log('Total lines in sidepanel.js:', lines.length);

// ChatExporter jaha jaha hai un lines ko dhundo
lines.forEach((line, idx) => {
  if (line.includes('class ChatExporter') || line.includes('ChatExporter') && (line.includes('=') || line.includes('static'))) {
    console.log(`Line ${idx + 1}: ${line.trim().substring(0, 80)}`);
  }
});