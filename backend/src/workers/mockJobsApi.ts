type JobRecord = {
  title: string;
  description: string;
  clientName: string;
  source: string;
};

export function fetchMockJobs(): JobRecord[] {
  return [
    {
      title: 'Senior Frontend Engineer',
      description: 'We are looking for a Senior Frontend Engineer to lead the development of our next-generation SaaS dashboard.\n\nKey Responsibilities:\n- Architect scalable React applications and optimize performance.\n- Mentor junior developers and conduct code reviews.\n- Collaborate with product and design teams to deliver high-quality UI.\n\nRequirements:\n- 5+ years of experience with React, TypeScript, and state management.\n- Strong understanding of web performance and accessibility.\n- Experience with testing frameworks like Jest and React Testing Library.',
      clientName: 'Acme Corp',
      source: 'JobBoardA',
    },
    {
      title: 'Backend Engineer',
      description: 'Beta LLC is seeking a skilled Backend Engineer to design, build, and maintain our core microservices architecture.\n\nWhat You Will Do:\n- Translate business requirements into robust RESTful APIs using Node.js.\n- Design database schemas and implement secure authentication (OAuth2/JWT).\n- Ensure high availability and optimize database queries.\n\nRequirements:\n- 3+ years of backend development experience.\n- Proficiency in Node.js and PostgreSQL.\n- Experience with Docker and AWS is a strong plus.',
      clientName: 'Beta LLC',
      source: 'JobBoardB',
    },
    {
      title: 'Data Scientist',
      description: 'Gamma Analytics is hiring a Data Scientist to help us uncover insights from large-scale customer behavior datasets.\n\nKey Responsibilities:\n- Build predictive machine learning models to improve our recommendation engine.\n- Perform exploratory data analysis (EDA) and create data pipelines.\n- Present findings to stakeholders using clear data visualizations.\n\nRequirements:\n- Strong proficiency in Python, Pandas, and Scikit-learn.\n- Experience with SQL and cloud ML services (AWS SageMaker/GCP Vertex AI).\n- Masters or PhD in a quantitative field is preferred.',
      clientName: 'Gamma Analytics',
      source: 'JobBoardA',
    },
    {
      title: 'Product Manager',
      description: 'We need an experienced Product Manager to own the end-to-end lifecycle of our flagship mobile application.\n\nWhat You Will Do:\n- Conduct user research and define product roadmaps.\n- Write detailed PRDs and collaborate with cross-functional teams using Agile.\n- Balance user needs with business objectives to drive growth.\n\nRequirements:\n- Proven track record of launching and scaling B2C mobile products.\n- Strong analytical skills and experience with A/B testing.\n- Excellent communication and stakeholder management skills.',
      clientName: 'Delta Products',
      source: 'JobBoardC',
    },
    {
      title: 'UI/UX Designer',
      description: 'Creative Studio is looking for a talented UI/UX Designer to revamp our clients e-commerce platform.\n\nKey Responsibilities:\n- Conduct user journey mapping and create wireframes.\n- Design high-fidelity interactive prototypes in Figma.\n- Deliver a complete design system and developer handoff documentation.\n\nRequirements:\n- Deep understanding of conversion rate optimization (CRO) and mobile-first design.\n- 4+ years of experience in product design.\n- A strong portfolio showcasing successful e-commerce or SaaS projects.',
      clientName: 'Creative Studio',
      source: 'JobBoardB',
    },
    {
      title: 'DevOps Engineer',
      description: 'OpsWorks is seeking a DevOps Engineer to modernize our infrastructure and streamline deployment processes.\n\nWhat You Will Do:\n- Design and maintain CI/CD pipelines using GitHub Actions and Jenkins.\n- Manage Kubernetes clusters and implement Infrastructure as Code (IaC) with Terraform.\n- Set up monitoring and alerting using Datadog and Prometheus.\n\nRequirements:\n- Strong expertise in AWS (EC2, EKS, RDS) and Linux administration.\n- Experience with container orchestration and security best practices.\n- Scripting skills in Bash or Python.',
      clientName: 'OpsWorks',
      source: 'JobBoardC',
    },
    {
      title: 'QA Engineer',
      description: 'QualityFirst is hiring a QA Engineer to elevate our software quality standards across web and mobile platforms.\n\nKey Responsibilities:\n- Design and implement comprehensive automated testing suites.\n- Write detailed test plans, perform regression testing, and track defects in Jira.\n- Integrate automated tests into the CI/CD pipeline.\n\nRequirements:\n- Proficiency in Cypress, Playwright, or Appium.\n- Experience with API testing tools like Postman.\n- Strong understanding of Agile testing methodologies.',
      clientName: 'QualityFirst',
      source: 'JobBoardA',
    },
    {
      title: 'Technical Writer',
      description: 'DocsRUs needs a Technical Writer to create world-class developer documentation for our public API.\n\nWhat You Will Do:\n- Work directly with engineering to understand complex technical concepts.\n- Translate concepts into clear, concise guides, tutorials, and API references.\n- Maintain and update existing documentation based on product releases.\n\nRequirements:\n- Experience with docs-as-code workflows (Markdown, Git).\n- Familiarity with Swagger/OpenAPI and developer portals.\n- Ability to write clean, engaging, and highly technical content.',
      clientName: 'DocsRUs',
      source: 'JobBoardB',
    },
    {
      title: 'Frontend Engineer',
      description: 'Acme Corp is looking for a Mid-Level Frontend Engineer to join our growing web team.\n\nKey Responsibilities:\n- Implement new features for our customer portal and fix bugs.\n- Improve overall site performance and ensure cross-browser compatibility.\n- Write clean, maintainable code and participate in peer reviews.\n\nRequirements:\n- Proficiency in modern JavaScript/TypeScript and React.\n- Experience with CSS-in-JS, Tailwind, or styled-components.\n- 2-4 years of professional frontend development experience.',
      clientName: 'Acme Corp',
      source: 'JobBoardA',
    },
    {
      title: 'Senior Backend Engineer',
      description: 'Beta LLC is seeking a Senior Backend Engineer to lead the scaling of our high-traffic payment processing services.\n\nWhat You Will Do:\n- Architect distributed systems and ensure 99.99% uptime.\n- Optimize complex database queries and manage message brokers.\n- Mentor junior engineers and enforce coding standards.\n\nRequirements:\n- Deep experience with Go or Java and microservices architecture.\n- Expertise in PostgreSQL, Kafka, or RabbitMQ.\n- Experience with distributed tracing and high-availability systems.',
      clientName: 'Beta LLC',
      source: 'JobBoardB',
    },
    {
      title: 'Intern - Software Engineer',
      description: 'Startup Hub is offering a 3-month Software Engineering Internship for passionate students or recent graduates.\n\nWhat You Will Do:\n- Work on real-world features and build internal tools.\n- Write unit tests and participate in daily Agile stand-ups.\n- Shadow senior engineers and learn industry best practices.\n\nWho You Are:\n- Strong foundation in computer science fundamentals.\n- Familiarity with Python or JavaScript.\n- Eager to learn, adapt, and grow in a fast-paced startup environment.',
      clientName: 'Startup Hub',
      source: 'JobBoardC',
    },
  ];
}