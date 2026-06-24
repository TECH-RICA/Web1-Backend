require('dotenv').config();
const db = require('./config/db');
const bcrypt = require('bcryptjs');

async function seed() {
  try {
    console.log('🔄 Cleaning existing database tables...');
    await db.none(`
      TRUNCATE TABLE 
        users, 
        profiles, 
        work_experiences, 
        education, 
        connections, 
        posts, 
        post_likes, 
        comments, 
        comment_likes, 
        reposts, 
        conversations, 
        conversation_participants, 
        messages, 
        notifications, 
        endorsements, 
        search_history, 
        jobs, 
        job_applications, 
        follows, 
        articles, 
        article_comments, 
        events, 
        event_attendees, 
        saved_posts, 
        saved_articles, 
        post_hashtags, 
        hashtags, 
        questions, 
        answers, 
        question_votes, 
        answer_votes, 
        chat_rooms, 
        chat_room_messages, 
        chat_room_stars
      RESTART IDENTITY CASCADE;
    `);

    console.log('🌱 Hashing seed passwords...');
    const passwordHash = await bcrypt.hash('password123', 10);

    console.log('🌱 Inserting 11 users...');
    const usersData = [
      { email: 'alex@techsphere.com', first_name: 'Alex', last_name: 'Developer', headline: 'Full Stack Engineer | React & Node.js Expert', bio: 'Passionate about building scalable web applications and developer tools. Open source contributor.', location: 'San Francisco, CA' },
      { email: 'sarah@techsphere.com', first_name: 'Sarah', last_name: 'Engineer', headline: 'DevOps Lead at CloudScale', bio: 'Kubernetes wizard and CI/CD specialist. Believer in continuous improvement and infrastructure as code.', location: 'Seattle, WA' },
      { email: 'john@techsphere.com', first_name: 'John', last_name: 'Designer', headline: 'Senior Product Designer at CreativeLabs', bio: 'Creating beautiful and accessible user interfaces. Form follows function. UX researcher.', location: 'New York, NY' },
      { email: 'jane@techsphere.com', first_name: 'Jane', last_name: 'Architect', headline: 'Software Architect at Enterprise Solutions', bio: 'Designing robust system architectures. Expert in distributed databases, microservices, and system reliability.', location: 'Austin, TX' },
      { email: 'michael@techsphere.com', first_name: 'Michael', last_name: 'Product', headline: 'Director of Product at TechSphere', bio: 'Defining the roadmap for the next generation of social networking for technical professionals.', location: 'Boston, MA' },
      { email: 'emily@techsphere.com', first_name: 'Emily', last_name: 'Researcher', headline: 'AI Research Scientist at DeepMind Labs', bio: 'Exploring deep neural networks, reinforcement learning, and transformers. Academic writer.', location: 'Chicago, IL' },
      { email: 'david@techsphere.com', first_name: 'David', last_name: 'Manager', headline: 'Engineering Manager at InnovateTech', bio: 'Supporting developers to do their best work. Servant leader, agile enthusiast, and coffee brewer.', location: 'Denver, CO' },
      { email: 'jessica@techsphere.com', first_name: 'Jessica', last_name: 'Data', headline: 'Lead Data Analyst | Python & SQL Expert', bio: 'Uncovering business insights from massive datasets. Visualization specialist.', location: 'Miami, FL' },
      { email: 'robert@techsphere.com', first_name: 'Robert', last_name: 'Cloud', headline: 'AWS Cloud Solutions Specialist', bio: 'Helping businesses migrate and scale in the cloud safely and cost-effectively.', location: 'Atlanta, GA' },
      { email: 'lisa@techsphere.com', first_name: 'Lisa', last_name: 'Security', headline: 'Cybersecurity Analyst & Pentester', bio: 'Securing APIs, cloud containers, and network perimeters. Ethical hacker and security blogger.', location: 'Los Angeles, CA' },
      { email: 'william@techsphere.com', first_name: 'William', last_name: 'Frontend', headline: 'Senior Frontend Engineer | CSS & Web Components', bio: 'Obsessed with pixel-perfection, micro-interactions, web performance, and animations.', location: 'Portland, OR' }
    ];

    const users = [];
    for (const u of usersData) {
      const inserted = await db.one(`
        INSERT INTO users (email, password_hash, first_name, last_name, headline, bio, location)
        VALUES ($1, $2, $3, $4, $5, $6, $7)
        RETURNING id, email, first_name, last_name
      `, [u.email, passwordHash, u.first_name, u.last_name, u.headline, u.bio, u.location]);
      users.push(inserted);
    }

    console.log('🌱 Inserting profiles...');
    const companies = ['TechSphere', 'CloudScale', 'CreativeLabs', 'InnovateTech', 'DeepMind Labs', 'Enterprise Solutions', 'Amazon', 'Google', 'Netflix'];
    const positions = ['Software Engineer', 'Senior DevOps Engineer', 'UX/UI Designer', 'Lead Developer', 'Research Associate', 'Solutions Architect', 'Manager'];
    const industries = ['Computer Software', 'Internet', 'Design', 'Artificial Intelligence', 'Information Technology'];

    for (let i = 0; i < users.length; i++) {
      const u = users[i];
      const details = usersData[i];
      const comp = companies[i % companies.length];
      const pos = positions[i % positions.length];
      const ind = industries[i % industries.length];
      const skills = [
        ['React', 'Node.js', 'PostgreSQL', 'TypeScript', 'Git'],
        ['Kubernetes', 'Docker', 'AWS', 'Terraform', 'CI/CD'],
        ['Figma', 'UI/UX', 'Prototyping', 'User Research', 'CSS'],
        ['Java', 'System Architecture', 'Spring Boot', 'SQL', 'Microservices'],
        ['Product Roadmap', 'Agile', 'Scrum', 'Stakeholder Management', 'Analytics'],
        ['Python', 'PyTorch', 'TensorFlow', 'Machine Learning', 'Data Science'],
        ['Leadership', 'Mentoring', 'Project Management', 'Agile', 'Jira'],
        ['SQL', 'Pandas', 'Tableau', 'Data Modeling', 'Python'],
        ['AWS', 'Cloud Architecture', 'Azure', 'Serverless', 'IAM'],
        ['Penetration Testing', 'OWASP', 'Cryptography', 'Linux', 'Network Security'],
        ['CSS Grid', 'Sass', 'HTML5', 'React Native', 'Web Performance']
      ][i % 11];

      await db.none(`
        INSERT INTO profiles (user_id, current_company, current_position, industry, skills, endorsements_count, followers_count, following_count, connections_count, about)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
        ON CONFLICT (user_id) DO NOTHING
      `, [u.id, comp, pos, ind, skills, i * 3, i * 15, i * 12, 10, details.bio]);
    }

    console.log('🌱 Inserting work experience...');
    for (let i = 0; i < users.length; i++) {
      const u = users[i];
      // Experience 1: Current
      await db.none(`
        INSERT INTO work_experiences (user_id, company_name, position_title, employment_type, start_date, is_current, description, location)
        VALUES ($1, $2, $3, 'Full-time', '2023-01-01', true, $4, $5)
      `, [u.id, companies[i % companies.length], positions[i % positions.length], `Leading complex initiatives and collaborating with cross-functional teams to build state-of-the-art platforms.`, usersData[i].location]);
      
      // Experience 2: Past
      await db.none(`
        INSERT INTO work_experiences (user_id, company_name, position_title, employment_type, start_date, end_date, is_current, description, location)
        VALUES ($1, $2, $3, 'Full-time', '2020-03-01', '2022-12-15', false, $4, $5)
      `, [u.id, companies[(i + 1) % companies.length], positions[(i + 1) % positions.length], `Responsible for core development, fixing performance bottlenecks, and writing clean, automated tests.`, 'Remote']);
    }

    console.log('🌱 Inserting education details...');
    for (let i = 0; i < users.length; i++) {
      const u = users[i];
      await db.none(`
        INSERT INTO education (user_id, school_name, degree, field_of_study, start_date, end_date, grade, description)
        VALUES ($1, 'Stanford University', 'Bachelor of Science', 'Computer Science', '2016-09-01', '2020-06-15', '3.8', 'Graduated with honors. Active member of Computer Science Society.')
      `, [u.id]);
    }

    console.log('🌱 Inserting skills endorsements...');
    for (let i = 1; i < users.length; i++) {
      await db.none(`
        INSERT INTO endorsements (user_id, endorsed_by_user_id, skill)
        VALUES ($1, $2, 'React')
        ON CONFLICT DO NOTHING
      `, [users[0].id, users[i].id]);
    }

    console.log('🌱 Inserting connections (both accepted and pending)...');
    for (let i = 2; i <= 7; i++) {
      await db.none(`
        INSERT INTO connections (user_id, connected_user_id, status, accepted_at)
        VALUES ($1, $2, 'accepted', CURRENT_TIMESTAMP)
        ON CONFLICT DO NOTHING
      `, [users[0].id, i]);
    }
    for (let i = 8; i <= 11; i++) {
      await db.none(`
        INSERT INTO connections (user_id, connected_user_id, status)
        VALUES ($2, $1, 'pending')
        ON CONFLICT DO NOTHING
      `, [users[0].id, i]);
    }
    for (let i = 2; i <= 6; i++) {
      await db.none(`
        INSERT INTO connections (user_id, connected_user_id, status, accepted_at)
        VALUES ($1, $2, 'accepted', CURRENT_TIMESTAMP)
        ON CONFLICT DO NOTHING
      `, [i, i + 1]);
    }

    console.log('🌱 Inserting follows...');
    for (let i = 1; i < users.length; i++) {
      await db.none(`
        INSERT INTO follows (follower_user_id, following_user_id)
        VALUES ($1, $2)
        ON CONFLICT DO NOTHING
      `, [users[0].id, users[i].id]);
      await db.none(`
        INSERT INTO follows (follower_user_id, following_user_id)
        VALUES ($2, $1)
        ON CONFLICT DO NOTHING
      `, [users[i].id, users[0].id]);
    }

    console.log('🌱 Inserting feed posts (text, image, video)...');
    const posts = [];
    const postsData = [
      { content: '🚀 Thrilled to announce that TechSphere has officially crossed 1 million active developer profiles! The community has been growing faster than we ever imagined. Big thanks to all the engineers, product builders, designers, and contributors who make this lounge special.', user_id: 5, image_urls: ['https://images.unsplash.com/photo-1522071820081-009f0129c71c'], video_url: null },
      { content: 'Here is a quick demo of the new auto-muting, loops-on-viewport, and vertical TikTok-style actions layout for videos in our social feed page. Let me know what you think of this micro-interaction layout!', user_id: 1, image_urls: [], video_url: 'https://www.w3schools.com/html/mov_bbb.mp4' },
      { content: 'Just published a comprehensive guide on modern CSS layout systems: CSS Flexbox vs. CSS Grid. When to use which, how to handle responsiveness without media queries, and clean alignment tricks. Read it in our articles page!', user_id: 11, image_urls: ['https://images.unsplash.com/photo-1498050108023-c5249f4df085'], video_url: null },
      { content: 'Quick DevOps tip: Docker layers cache can save you gigabytes and hours in CI pipelines. Always group run commands and clean apk/apt cache in the same RUN line. Example:\n\nRUN apt-get update && apt-get install -y nodejs && rm -rf /var/lib/apt/lists/*', user_id: 2, image_urls: [], video_url: null },
      { content: 'Figma to React workflow is finally getting seamless with design tokens. I created a small CLI utility that translates custom HSL properties directly to CSS variables. Happy to share if anyone is interested.', user_id: 3, image_urls: ['https://images.unsplash.com/photo-1531403009284-440f080d1e12'], video_url: null },
      { content: 'System performance audit: We noticed our Postgres database CPU spiked during heavy searches. Adding composite indexes on commonly queried fields like connections(user_id, status) brought down queries from 40ms to under 1.2ms!', user_id: 4, image_urls: [], video_url: null },
      { content: 'Are transformer models going to completely replace traditional search query parsers? Here is my breakdown of neural semantic search in corporate databases. Let me know your thoughts.', user_id: 6, image_urls: [], video_url: null },
      { content: 'Excited to announce my team is hiring 3 Junior Web Developers. Fully remote options, excellent mentorship program, and standard learning allowances. Send a DM or check out our Opportunities Hub page!', user_id: 7, image_urls: ['https://images.unsplash.com/photo-1504384308090-c894fdcc538d'], video_url: null },
      { content: 'SQL Tip: Do NOT use SELECT COUNT(*) on huge tables for active counts. Fetch approximate statistics from system catalogues instead. The speed boost is absolutely wild.', user_id: 8, image_urls: [], video_url: null },
      { content: 'Securing cloud nodes with minimal footprint. How many of you run security scanners as part of your commit hooks? We just implemented security linting and caught 3 credentials leakage.', user_id: 10, image_urls: [], video_url: null }
    ];

    for (const p of postsData) {
      const inserted = await db.one(`
        INSERT INTO posts (user_id, content, image_urls, video_url, likes_count, comments_count)
        VALUES ($1, $2, $3, $4, $5, $6)
        RETURNING id, user_id
      `, [p.user_id, p.content, p.image_urls, p.video_url, 0, 0]);
      posts.push(inserted);
    }

    console.log('🌱 Inserting post likes...');
    for (let i = 0; i < posts.length; i++) {
      const usersToLike = [1, 2, 3, 4, 5].filter(uid => uid !== posts[i].user_id);
      for (const uid of usersToLike) {
        await db.none(`
          INSERT INTO post_likes (post_id, user_id)
          VALUES ($1, $2)
          ON CONFLICT DO NOTHING
        `, [posts[i].id, uid]);
      }
      await db.none(`
        UPDATE posts SET likes_count = $1 WHERE id = $2
      `, [usersToLike.length, posts[i].id]);
    }

    console.log('🌱 Inserting comments...');
    const commentTexts = [
      'Amazing milestone! TechSphere is the place to be for devs.',
      'This vertical action overlay works beautifully. Loving the Tik-tok layout.',
      'CSS Grid is so much cleaner for layout alignments. Thanks for sharing!',
      'Awesome tip! Docker caching is a lifesaver.',
      'Would love to try that Figma tool. UI token translation is tedious.',
      'Great index optimization. 1.2ms is extremely fast.',
      'Fascinating insights. Semantic search is definitely the future.',
      'Shared with my network. Great remote job opportunities!',
      'Catalog queries are extremely fast in pg. Thanks for the tip!',
      'Securing pipelines is essential. Will try implementation today.'
    ];

    for (let i = 0; i < posts.length; i++) {
      const commenterId = (posts[i].user_id % 11) + 1; // pick another user
      await db.none(`
        INSERT INTO comments (post_id, user_id, content)
        VALUES ($1, $2, $3)
      `, [posts[i].id, commenterId, commentTexts[i]]);
      
      await db.none(`
        INSERT INTO comments (post_id, user_id, content)
        VALUES ($1, $2, $3)
      `, [posts[i].id, 1, `Yes, totally agree on this point!`]);

      await db.none(`
        UPDATE posts SET comments_count = 2 WHERE id = $1
      `, [posts[i].id]);
    }

    console.log('🌱 Inserting jobs...');
    const jobsData = [
      { title: 'Senior React Developer', description: 'We are seeking a senior engineer to drive our core React client app structure. Expert in state management, hooks, and responsive micro-layouts.', location: 'San Francisco, CA', employment_type: 'Full-time', experience_level: 'Senior', salary_min: 150000, salary_max: 180000, skills_required: ['React', 'TypeScript', 'Redux', 'CSS Grid'] },
      { title: 'DevOps / Kubernetes Architect', description: 'Help manage and scale cloud nodes across AWS and hybrid environments. Deep knowledge of Kubernetes clusters, CI pipelines, and security protocols.', location: 'Seattle, WA', employment_type: 'Full-time', experience_level: 'Senior', salary_min: 170000, salary_max: 210000, skills_required: ['Kubernetes', 'AWS', 'Docker', 'Terraform'] },
      { title: 'Frontend Developer (UI/UX focused)', description: 'Collaborate with designers to implement sleek, accessible user-facing components. Focus on animations, rendering speed, and custom stylesheets.', location: 'Remote (US)', employment_type: 'Full-time', experience_level: 'Mid', salary_min: 110000, salary_max: 140000, skills_required: ['HTML5', 'Sass', 'Figma', 'React'] },
      { title: 'Junior Backend Developer', description: 'Great starting opportunity to join our database optimization team. Learn pg-promise, schema design, connection pooling, and REST APIs.', location: 'Austin, TX', employment_type: 'Full-time', experience_level: 'Entry', salary_min: 80000, salary_max: 105000, skills_required: ['Node.js', 'PostgreSQL', 'Express', 'SQL'] },
      { title: 'Lead Product Manager', description: 'Own the roadmap for developer community integrations. Work closely with software engineers, designers, and analytics to deliver user wow-factor.', location: 'Boston, MA', employment_type: 'Full-time', experience_level: 'Senior', salary_min: 160000, salary_max: 195000, skills_required: ['Agile', 'Jira', 'Analytics', 'Strategy'] },
      { title: 'AI Research Scientist', description: 'Investigate large language model scaling laws and prompt tuning configurations. Research new neural parser paradigms.', location: 'Chicago, IL', employment_type: 'Full-time', experience_level: 'Senior', salary_min: 180000, salary_max: 230000, skills_required: ['Python', 'PyTorch', 'Transformers', 'Data Science'] },
      { title: 'Data Analyst Associate', description: 'Analyze product usage patterns, generate dashboards, and report retention stats. Write performant SQL queries.', location: 'Denver, CO', employment_type: 'Full-time', experience_level: 'Entry', salary_min: 75000, salary_max: 95000, skills_required: ['SQL', 'Tableau', 'Excel', 'Python'] },
      { title: 'Security Auditor & Analyst', description: 'Conduct regular penetration testing, run code scans, secure API endpoints, and establish security standards for repositories.', location: 'Remote (US)', employment_type: 'Contract', experience_level: 'Mid', salary_min: 120000, salary_max: 155000, skills_required: ['Penetration Testing', 'Linux', 'OWASP', 'API Security'] },
      { title: 'Database Developer / Admin', description: 'Help manage and scale cluster databases. Optimize long-running queries, connection pools, and database replication.', location: 'Atlanta, GA', employment_type: 'Full-time', experience_level: 'Mid', salary_min: 130000, salary_max: 165000, skills_required: ['PostgreSQL', 'SQL', 'Query Optimization'] },
      { title: 'QA Automation Engineer', description: 'Develop automated browser tests using Playwright and Cypress. Validate backend integrations and layout responsiveness.', location: 'New York, NY', employment_type: 'Full-time', experience_level: 'Mid', salary_min: 100000, salary_max: 130000, skills_required: ['Playwright', 'JavaScript', 'Cypress', 'CI/CD'] }
    ];

    const jobs = [];
    for (let i = 0; i < jobsData.length; i++) {
      const job = jobsData[i];
      const posterId = users[i % users.length].id;
      const inserted = await db.one(`
        INSERT INTO jobs (title, description, location, employment_type, experience_level, salary_min, salary_max, skills_required, posted_by_user_id)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
        RETURNING id
      `, [job.title, job.description, job.location, job.employment_type, job.experience_level, job.salary_min, job.salary_max, job.skills_required, posterId]);
      jobs.push(inserted);
    }

    console.log('🌱 Inserting job applications...');
    for (let i = 0; i < jobs.length; i++) {
      const applicantId = users[(i + 1) % users.length].id;
      await db.none(`
        INSERT INTO job_applications (job_id, user_id, resume_url, cover_letter, status)
        VALUES ($1, $2, $3, $4, 'applied')
        ON CONFLICT (job_id, user_id) DO NOTHING
      `, [jobs[i].id, applicantId, 'https://raw.githubusercontent.com/resume/sample.pdf', 'I am super excited to apply for this technical opportunity! I have the required skills.']);
    }

    console.log('🌱 Inserting articles...');
    const articlesData = [
      { title: 'Building Scalable React Applications in 2026', content: 'Building React applications at scale requires careful consideration of folder structure, API layer segregation, caching strategies, and performance boundaries. In this article, we outline our recommended setup using Vite, Zustand, and React-Query...', featured_image_url: 'https://images.unsplash.com/photo-1517694712202-14dd9538aa97' },
      { title: 'Best Practices for Running Kubernetes on AWS', content: 'Running production workloads on Amazon EKS requires robust networking configs, secure identity management (IRSA), resource limits scaling, and structured log management. We explore scaling settings here...', featured_image_url: 'https://images.unsplash.com/photo-1498050108023-c5249f4df085' },
      { title: 'Mastering Figma Design Tokens and Style Libraries', content: 'Aligning design and development requires a shared source of truth. Design tokens represent style values (like brand color, spacing, fonts) that can be translated directly to CSS properties, making updates dynamic...', featured_image_url: 'https://images.unsplash.com/photo-1531403009284-440f080d1e12' },
      { title: 'A Practical Introduction to SQL Query Execution Plans', content: 'Understanding database execution plans is the difference between a query taking 5 minutes and 5 milliseconds. We walk through reading EXPLAIN outputs, scanning index lookups, and resolving sorting overhead...', featured_image_url: 'https://images.unsplash.com/photo-1504384308090-c894fdcc538d' },
      { title: 'Shaping Product Roadmaps: An Agile Guide', content: 'Product management is less about writing requirements and more about driving outcome-oriented alignment. Learn how to map feature milestones into cohesive, iterative releases while keeping development focused...', featured_image_url: 'https://images.unsplash.com/photo-1522071820081-009f0129c71c' },
      { title: 'Understanding Transformer Scaling Laws in NLP', content: 'Why do LLMs behave the way they do? We check parameter vs dataset sizes, compute budgets, and how newer pre-training datasets are designed to extract optimal performance under fixed parameters...', featured_image_url: 'https://images.unsplash.com/photo-1504384308090-c894fdcc538d' },
      { title: 'Writing Performant SQL Queries: Top 10 Tips', content: 'Avoid common pitfalls like using SELECT *, running subqueries inside loops, neglecting indexes, or failing to understand query caching. This practical list guarantees immediately faster analytics queries...', featured_image_url: 'https://images.unsplash.com/photo-1517694712202-14dd9538aa97' },
      { title: 'API Security 101: Preventing OWASP Vulnerabilities', content: 'API endpoints are the primary target for modern cybersecurity attacks. We provide code snippets to prevent broken authorization, credentials leakage, injection vulnerabilities, and XML entity exploits...', featured_image_url: 'https://images.unsplash.com/photo-1498050108023-c5249f4df085' },
      { title: 'Advanced CSS Layouts with CSS Grid and Subgrid', content: 'CSS subgrid allows nested layouts to inherit column or row sizing rules from their parents. Learn how this solves alignment bugs and makes card grids look flawless across dynamic height text...', featured_image_url: 'https://images.unsplash.com/photo-1531403009284-440f080d1e12' },
      { title: 'Playwright vs. Cypress: End-to-End Testing Comparison', content: 'Choosing the right E2E testing framework is essential for UI quality control. We run a head-to-head comparison of test execution speed, network interception, auto-waiting logic, and parallel pipeline integration...', featured_image_url: 'https://images.unsplash.com/photo-1504384308090-c894fdcc538d' }
    ];

    const articles = [];
    for (let i = 0; i < articlesData.length; i++) {
      const art = articlesData[i];
      const authorId = users[i % users.length].id;
      const inserted = await db.one(`
        INSERT INTO articles (user_id, title, content, featured_image_url, likes_count, comments_count, views_count, is_published, published_at)
        VALUES ($1, $2, $3, $4, $5, $6, $7, true, CURRENT_TIMESTAMP - INTERVAL '${i} days')
        RETURNING id
      `, [authorId, art.title, art.content, art.featured_image_url, 12 + i, 2, 100 + i * 23]);
      articles.push(inserted);
    }

    console.log('🌱 Seeding article comments...');
    for (let i = 0; i < articles.length; i++) {
      const commenterId = (articles[i].id % 11) + 1;
      await db.none(`
        INSERT INTO article_comments (article_id, user_id, content)
        VALUES ($1, $2, \'Very helpful article! Thanks for the clean breakdown.\')
      `, [articles[i].id, commenterId]);
      await db.none(`
        INSERT INTO article_comments (article_id, user_id, content)
        VALUES ($1, $2, \'I learned a lot from this summary. Bookmarked!\')
      `, [articles[i].id, 1]);
    }

    console.log('🌱 Inserting questions and answers (Stack Overflow clone)...');
    const questionsData = [
      { title: 'How to center a div horizontally and vertically using Flexbox?', content: 'I am trying to center a div element inside its parent container both horizontally and vertically. I have tried margins, but it does not seem to work dynamically. What is the modern CSS way to achieve this using Flexbox?', tags: ['html', 'css', 'flexbox', 'layout'] },
      { title: 'What is the difference between Promise.all and Promise.allSettled in JavaScript?', content: 'I have multiple asynchronous requests that I want to run in parallel. Promise.all fails fast if any promise rejects. What does Promise.allSettled do differently, and when should I use one over the other?', tags: ['javascript', 'es6', 'asynchronous', 'promises'] },
      { title: 'React 19 Server Components: How to pass data from Server Component to Client Component?', content: 'I am exploring React 19 and Server Components. I have fetched data on the Server Component and want to pass it down to a Client Component. What are the rules and restrictions for props passed across the server-client boundary?', tags: ['reactjs', 'frontend', 'server-components'] },
      { title: 'How to write a simple seed script for pg-promise in Node.js?', content: 'I need to run a Javascript seed file that connects to Neon database, truncates tables and seeds data. What is the recommended way to structure execution using a pg-promise transaction?', tags: ['node.js', 'postgres', 'pg-promise', 'database'] },
      { title: 'What is Kubernetes HPA and how to scale pods based on custom metrics?', content: 'I want to scale my deployment pods based on queue length or request rates rather than default CPU or Memory metrics. How do I configure Prometheus Adapter for this?', tags: ['kubernetes', 'devops', 'scaling', 'prometheus'] },
      { title: 'How to secure Express API endpoints using JWT tokens?', content: 'What is the best way to write a custom authentication middleware in Express to verify bearer tokens and append user profiles?', tags: ['node.js', 'express', 'jwt', 'security'] },
      { title: 'How does CSS grid subgrid feature work?', content: 'I have a list of cards where each card has a header, main, and footer. I want header columns to align across all cards dynamically. How can grid subgrid solve this?', tags: ['css', 'css-grid', 'subgrid', 'layout'] },
      { title: 'How to analyze database query speed and locate missing indexes?', content: 'I am experiencing performance lag in Postgres queries. How do I read query analyzer logs or run statements to check indexing?', tags: ['postgres', 'sql', 'indexing', 'performance'] },
      { title: 'What is the difference between useEffect and useLayoutEffect in React?', content: 'I notice visual flicker in my component layout calculations. Will switching to useLayoutEffect help resolve layout updates?', tags: ['reactjs', 'javascript', 'frontend', 'hooks'] },
      { title: 'How to write robust end-to-end tests using Playwright?', content: 'I want to write browser automation scripts to test authentication states, localStorage caching, and button clicks. Any best practice examples?', tags: ['playwright', 'testing', 'qa', 'automation'] }
    ];

    const questions = [];
    for (let i = 0; i < questionsData.length; i++) {
      const q = questionsData[i];
      const userId = users[i % users.length].id;
      const inserted = await db.one(`
        INSERT INTO questions (user_id, title, content, tags, views_count, votes_count)
        VALUES ($1, $2, $3, $4, $5, $6)
        RETURNING id
      `, [userId, q.title, q.content, q.tags, 150 + i * 14, 10 + i * 2]);
      questions.push(inserted);
    }

    console.log('🌱 Inserting answers...');
    for (let i = 0; i < questions.length; i++) {
      const q = questions[i];
      const answererId = (q.id % 11) + 1;
      
      await db.none(`
        INSERT INTO answers (question_id, user_id, content, votes_count, is_accepted)
        VALUES ($1, $2, $3, $4, true)
      `, [q.id, answererId, `This is the resolved solution for: "${questionsData[i].title}". Ensure you read the documentation, verify environment settings, and structure the components according to standard best practices. Let me know if you hit any blocker.`, 8 + i, true]);

      await db.none(`
        INSERT INTO answers (question_id, user_id, content, votes_count, is_accepted)
        VALUES ($1, $2, $3, $4, false)
      `, [q.id, 1, `An alternative approach would be to check if you can simplify the configuration, or run a check using diagnostic logs first.`, 2 + i, false]);
    }

    console.log('🌱 Inserting chat rooms...');
    const chatRoomsData = [
      { name: 'JavaScript & TypeScript Lounge', description: 'The main hangout room for JavaScript, TypeScript, Node.js, and web dev enthusiasts.', tags: ['javascript', 'typescript', 'node', 'react'] },
      { name: 'Python Den', description: 'Discuss Flask, Django, FastAPI, Machine Learning, and standard library tricks here.', tags: ['python', 'fastapi', 'django', 'ai'] },
      { name: 'Rustaceans', description: 'Discuss memory safety, cargo packages, async runtimes, and system tooling.', tags: ['rust', 'cargo', 'systems'] },
      { name: 'Go Gophers', description: 'Chat about concurrency, channels, microservices, and fast compilations.', tags: ['go', 'concurrency', 'microservices'] },
      { name: 'DevOps & Cloud Scale', description: 'Infrastructure discussions, Terraform files, Kubernetes networks, and AWS setups.', tags: ['devops', 'kubernetes', 'aws', 'docker'] },
      { name: 'Database & SQL Performance', description: 'Discuss table normalization, indexing speeds, SQL syntax, and Postgres commands.', tags: ['postgres', 'sql', 'database', 'nosql'] },
      { name: 'AI & ML Innovations', description: 'ChatGPT, DeepMind neural layers, prompt design patterns, and datasets training.', tags: ['ai', 'ml', 'nlp', 'transformers'] },
      { name: 'UI/UX & Design Systems', description: 'Discuss CSS styles, HSL palettes, Figma mockups, and layout structures.', tags: ['design', 'css', 'figma', 'ux'] },
      { name: 'General Chat Lounge', description: 'Watercooler conversations, developer memes, daily tech news, and casual chat.', tags: ['social', 'general', 'memes'] },
      { name: 'Career Development Hub', description: 'Networking advice, interview preparations, remote opportunities, and resume help.', tags: ['career', 'interviews', 'jobs'] }
    ];

    const chatRooms = [];
    for (let i = 0; i < chatRoomsData.length; i++) {
      const room = chatRoomsData[i];
      const ownerId = users[i % users.length].id;
      const inserted = await db.one(`
        INSERT INTO chat_rooms (name, description, tags, owner_id)
        VALUES ($1, $2, $3, $4)
        RETURNING id
      `, [room.name, room.description, room.tags, ownerId]);
      chatRooms.push(inserted);
    }

    console.log('🌱 Inserting chat room messages & stars...');
    for (let i = 0; i < chatRooms.length; i++) {
      const roomId = chatRooms[i].id;
      const msg1 = await db.one(`
        INSERT INTO chat_room_messages (room_id, sender_id, content)
        VALUES ($1, $2, $3)
        RETURNING id
      `, [roomId, users[i % users.length].id, `Hello everyone! Welcome to the ${chatRoomsData[i].name} room!`]);
      
      await db.none(`INSERT INTO chat_room_stars (message_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`, [msg1.id, users[0].id]);

      await db.none(`
        INSERT INTO chat_room_messages (room_id, sender_id, content)
        VALUES ($1, $2, $3)
      `, [roomId, users[(i + 1) % users.length].id, `Hey! Glad to be here. Let's discuss some code configs.`]);
    }

    console.log('🌱 Inserting 10 Direct Message conversations & messages...');
    for (let i = 1; i < users.length; i++) {
      const otherUser = users[i];
      const conversation = await db.one(`
        INSERT INTO conversations (title)
        VALUES ($1)
        RETURNING id
      `, [`Chat with ${otherUser.first_name}`]);

      await db.none(`
        INSERT INTO conversation_participants (conversation_id, user_id)
        VALUES ($1, $2), ($1, $3)
        ON CONFLICT DO NOTHING
      `, [conversation.id, users[0].id, otherUser.id]);

      await db.none(`
        INSERT INTO messages (conversation_id, sender_id, content, is_read)
        VALUES ($1, $2, $3, false)
      `, [conversation.id, otherUser.id, `Hey Alex, I saw your post on TikTok-style layout in our feed! It looks awesome. Are the files public?`, false]);

      await db.none(`
        INSERT INTO messages (conversation_id, sender_id, content, is_read)
        VALUES ($1, $2, $3, true)
      `, [conversation.id, users[0].id, `Hey ${otherUser.first_name}! Thanks, yes, they are completely pushed to the main techsphere branch! Let me know if you run into any setup issues.`, true]);
    }

    console.log('🌱 Creating and Inserting trending topics...');
    await db.none(`
      CREATE TABLE IF NOT EXISTS trending_topics (
        id SERIAL PRIMARY KEY,
        name VARCHAR(100) NOT NULL,
        discussion_count INTEGER DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
      TRUNCATE TABLE trending_topics RESTART IDENTITY CASCADE;
    `);

    const trendingTopics = [
      { name: 'React 19', count: 234 },
      { name: 'TypeScript 5.0', count: 189 },
      { name: 'Web Performance', count: 156 },
      { name: 'AI Engineering', count: 142 },
      { name: 'GraphQL', count: 98 }
    ];
    for (const t of trendingTopics) {
      await db.none(`
        INSERT INTO trending_topics (name, discussion_count)
        VALUES ($1, $2)
      `, [t.name, t.count]);
    }

    console.log('✅ Database successfully populated with 10+ items per section!');
    process.exit(0);
  } catch (err) {
    console.error('❌ Seeding error:', err);
    process.exit(1);
  }
}

seed();
