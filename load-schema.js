require('dotenv').config();
const fs = require('fs');
const path = require('path');
const db = require('./config/db');

async function loadSchema() {
  try {
    const schemaPath = path.join(__dirname, '..', 'schema.sql');
    console.log(`Reading schema from: ${schemaPath}`);
    const schemaSql = fs.readFileSync(schemaPath, 'utf8');
    
    console.log('Connecting to Neon database and applying schema...');
    await db.none(schemaSql);
    
    console.log('✅ Database schema loaded successfully!');
    process.exit(0);
  } catch (err) {
    console.error('❌ Error loading database schema:', err);
    process.exit(1);
  }
}

loadSchema();
