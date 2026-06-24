require('dotenv').config();
const db = require('./config/db');
const bcrypt = require('bcryptjs');

async function runSchemaAndSeed() {
  try {
    console.log('🔄 Checking database connection and initializing new tables...');

    // 1. Create tables
    await db.none(`
      CREATE TABLE IF NOT EXISTS questions (
          id SERIAL PRIMARY KEY,
          user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          title VARCHAR(255) NOT NULL,
          content TEXT NOT NULL,
          tags VARCHAR(50)[],
          views_count INTEGER DEFAULT 0,
          votes_count INTEGER DEFAULT 0,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS answers (
          id SERIAL PRIMARY KEY,
          question_id INTEGER NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
          user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          content TEXT NOT NULL,
          votes_count INTEGER DEFAULT 0,
          is_accepted BOOLEAN DEFAULT FALSE,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS question_votes (
          id SERIAL PRIMARY KEY,
          user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          question_id INTEGER NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
          vote_value INTEGER NOT NULL CHECK (vote_value IN (1, -1)),
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          UNIQUE(user_id, question_id)
      );

      CREATE TABLE IF NOT EXISTS answer_votes (
          id SERIAL PRIMARY KEY,
          user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          answer_id INTEGER NOT NULL REFERENCES answers(id) ON DELETE CASCADE,
          vote_value INTEGER NOT NULL CHECK (vote_value IN (1, -1)),
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          UNIQUE(user_id, answer_id)
      );

      CREATE TABLE IF NOT EXISTS chat_rooms (
          id SERIAL PRIMARY KEY,
          name VARCHAR(255) NOT NULL,
          description TEXT,
          tags VARCHAR(50)[],
          owner_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS chat_room_messages (
          id SERIAL PRIMARY KEY,
          room_id INTEGER NOT NULL REFERENCES chat_rooms(id) ON DELETE CASCADE,
          sender_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          content TEXT NOT NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS chat_room_stars (
          id SERIAL PRIMARY KEY,
          message_id INTEGER NOT NULL REFERENCES chat_room_messages(id) ON DELETE CASCADE,
          user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          UNIQUE(message_id, user_id)
      );

      CREATE INDEX IF NOT EXISTS idx_questions_user_id ON questions(user_id);
      CREATE INDEX IF NOT EXISTS idx_questions_created_at ON questions(created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_answers_question_id ON answers(question_id);
      CREATE INDEX IF NOT EXISTS idx_chat_room_messages_room_id ON chat_room_messages(room_id);
    `);

    console.log('✅ Tables created/checked.');

    // 2. Ensure we have users to assign things to
    let user = await db.oneOrNone("SELECT id FROM users ORDER BY id LIMIT 1");
    if (!user) {
      console.log('🌱 No users found. Creating a seed developer user...');
      const passwordHash = await bcrypt.hash('password123', 10);
      user = await db.one(`
        INSERT INTO users (email, password_hash, first_name, last_name, headline, bio, location)
        VALUES ($1, $2, $3, $4, $5, $6, $7)
        RETURNING id
      `, ['dev@techsphere.com', passwordHash, 'Alex', 'Developer', 'Full Stack Developer', 'Coding enthusiast & tech blogger', 'San Francisco, CA']);
    }

    const userId = user.id;

    // Check if we already have questions
    const qCount = await db.one("SELECT COUNT(*) FROM questions");
    if (parseInt(qCount.count) === 0) {
      console.log('🌱 Seeding initial questions...');

      // Question 1
      const q1 = await db.one(`
        INSERT INTO questions (user_id, title, content, tags, views_count, votes_count)
        VALUES ($1, $2, $3, $4, $5, $6) RETURNING id
      `, [
        userId,
        'How to center a div horizontally and vertically using Flexbox?',
        'I am trying to center a `div` element inside its parent container both horizontally and vertically. I have tried adjusting margins, but it does not seem to work dynamically. What is the modern CSS way to achieve this using Flexbox?',
        ['html', 'css', 'flexbox', 'layout'],
        142,
        15
      ]);

      // Answers for Question 1
      const a1 = await db.one(`
        INSERT INTO answers (question_id, user_id, content, votes_count, is_accepted)
        VALUES ($1, $2, $3, $4, $5) RETURNING id
      `, [
        q1.id,
        userId,
        `The easiest and most modern way to do this is with CSS Flexbox.

Set the parent container's display to \`flex\`, and then use \`justify-content\` and \`align-items\`:

\`\`\`css
.parent-container {
    display: flex;
    justify-content: center; /* centers child horizontally */
    align-items: center;     /* centers child vertically */
    height: 100vh;           /* give it a height so vertical centering is visible */
}
\`\`\`

Here is a short explanation of the properties:
* **\`display: flex\`** defines the container as a flex container.
* **\`justify-content: center\`** aligns items along the main axis (horizontally).
* **\`align-items: center\`** aligns items along the cross axis (vertically).`,
        12,
        true
      ]);

      await db.none(`
        INSERT INTO answers (question_id, user_id, content, votes_count)
        VALUES ($1, $2, $3, $4)
      `, [
        q1.id,
        userId,
        `Alternatively, if you are using CSS Grid, you can center a child element with even less code:

\`\`\`css
.parent-container {
    display: grid;
    place-items: center;
    height: 100vh;
}
\`\`\``,
        4
      ]);

      // Question 2
      const q2 = await db.one(`
        INSERT INTO questions (user_id, title, content, tags, views_count, votes_count)
        VALUES ($1, $2, $3, $4, $5, $6) RETURNING id
      `, [
        userId,
        'What is the difference between Promise.all and Promise.allSettled in JavaScript?',
        'I have multiple asynchronous requests that I want to run in parallel. I know that `Promise.all` fails fast if any promise rejects. What does `Promise.allSettled` do differently, and when should I use one over the other?',
        ['javascript', 'es6', 'asynchronous', 'promises'],
        88,
        8
      ]);

      // Answer for Question 2
      await db.none(`
        INSERT INTO answers (question_id, user_id, content, votes_count, is_accepted)
        VALUES ($1, $2, $3, $4, $5)
      `, [
        q2.id,
        userId,
        `Here are the key differences:

1. **\`Promise.all\`**:
   * **Behavior**: Fails immediately (short-circuits) if any of the input promises reject. If one fails, the entire request rejects with that specific error.
   * **Use Case**: Best used when your requests are mutually dependent. If one call fails, you cannot proceed.

2. **\`Promise.allSettled\`**:
   * **Behavior**: Always waits for all promises to either resolve or reject. It never rejects. Instead, it returns an array of objects describing the outcome of each promise (e.g. \`{ status: "fulfilled", value: ... }\` or \`{ status: "rejected", reason: ... }\`).
   * **Use Case**: Best when you have independent operations where you want to know the outcome of all tasks, even if some of them fail.

Example:
\`\`\`javascript
const promises = [fetch('/api/user'), fetch('/api/settings')];
const results = await Promise.allSettled(promises);
// results will contain details about both endpoints regardless of whether one fails
\`\`\``,
        9,
        true
      ]);

      // Question 3
      await db.none(`
        INSERT INTO questions (user_id, title, content, tags, views_count, votes_count)
        VALUES ($1, $2, $3, $4, $5, $6)
      `, [
        userId,
        'React 19 Server Components: How to pass data from Server Component to Client Component?',
        'I am exploring React 19 and Server Components. I have fetched data on the Server Component and want to pass it down to a Client Component. What are the rules and restrictions for props passed across the server-client boundary?',
        ['reactjs', 'nextjs', 'frontend', 'server-components'],
        55,
        3
      ]);
    }

    // Check if we have chat rooms
    const rCount = await db.one("SELECT COUNT(*) FROM chat_rooms");
    if (parseInt(rCount.count) === 0) {
      console.log('🌱 Seeding initial chat rooms...');

      const room1 = await db.one(`
        INSERT INTO chat_rooms (name, description, tags, owner_id)
        VALUES ($1, $2, $3, $4) RETURNING id
      `, [
        'JavaScript & TypeScript Lounge',
        'The main hangout room for JavaScript, TypeScript, Node.js, and web dev enthusiasts.',
        ['javascript', 'typescript', 'node', 'react'],
        userId
      ]);

      const room2 = await db.one(`
        INSERT INTO chat_rooms (name, description, tags, owner_id)
        VALUES ($1, $2, $3, $4) RETURNING id
      `, [
        'Python Den',
        'Discuss Flask, Django, FastAPI, Machine Learning, and standard library tricks here.',
        ['python', 'fastapi', 'django', 'ai'],
        userId
      ]);

      const room3 = await db.one(`
        INSERT INTO chat_rooms (name, description, tags, owner_id)
        VALUES ($1, $2, $3, $4) RETURNING id
      `, [
        'TechSphere Watercooler',
        'General chatting, casual discussion, memes, and community posts.',
        ['social', 'lounge', 'general'],
        userId
      ]);

      console.log('🌱 Seeding initial messages in rooms...');
      const msg1 = await db.one(`
        INSERT INTO chat_room_messages (room_id, sender_id, content)
        VALUES ($1, $2, $3) RETURNING id
      `, [room1.id, userId, 'Hello everyone! Welcome to the JavaScript & TypeScript general lounge room!']);

      await db.none(`INSERT INTO chat_room_stars (message_id, user_id) VALUES ($1, $2)`, [msg1.id, userId]);

      await db.none(`
        INSERT INTO chat_room_messages (room_id, sender_id, content)
        VALUES ($1, $2, $3)
      `, [room1.id, userId, 'Feel free to share code snippets, ask questions, or just hang out. Remember that shift+enter creates a new line.']);

      await db.none(`
        INSERT INTO chat_room_messages (room_id, sender_id, content)
        VALUES ($1, $2, $3)
      `, [room2.id, userId, 'Hello python programmers! What frameworks are you working on today? FastAPI vs Django?']);

      await db.none(`
        INSERT INTO chat_room_messages (room_id, sender_id, content)
        VALUES ($1, $2, $3)
      `, [room3.id, userId, 'Lunch time! What is everyone eating today? 🍕']);
    }

    console.log('✅ Database successfully initialized with Stack Overflow tables and seed data!');
    process.exit(0);
  } catch (err) {
    console.error('❌ Error executing database script:', err);
    process.exit(1);
  }
}

runSchemaAndSeed();
