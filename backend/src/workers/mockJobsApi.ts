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
      description: 'Build and maintain React applications.',
      clientName: 'Acme Corp',
      source: 'JobBoardA',
    },
    {
      title: 'Backend Engineer',
      description: 'Design REST APIs and services.',
      clientName: 'Beta LLC',
      source: 'JobBoardB',
    },
    {
      title: 'Data Scientist',
      description: 'Analyze data and build ML models.',
      clientName: 'Gamma Analytics',
      source: 'JobBoardA',
    },
    {
      title: 'Product Manager',
      description: 'Lead product development cycles.',
      clientName: 'Delta Products',
      source: 'JobBoardC',
    },
    {
      title: 'UI/UX Designer',
      description: 'Design intuitive user interfaces.',
      clientName: 'Creative Studio',
      source: 'JobBoardB',
    },
    {
      title: 'DevOps Engineer',
      description: 'Manage CI/CD pipelines and infra.',
      clientName: 'OpsWorks',
      source: 'JobBoardC',
    },
    {
      title: 'QA Engineer',
      description: 'Implement automated testing suites.',
      clientName: 'QualityFirst',
      source: 'JobBoardA',
    },
    {
      title: 'Technical Writer',
      description: 'Create developer documentation and guides.',
      clientName: 'DocsRUs',
      source: 'JobBoardB',
    },
    {
      title: 'Frontend Engineer',
      description: 'Work on web frontend features.',
      clientName: 'Acme Corp',
      source: 'JobBoardA',
    },
    {
      title: 'Senior Backend Engineer',
      description: 'Scale backend services and databases.',
      clientName: 'Beta LLC',
      source: 'JobBoardB',
    },
    {
      title: 'Intern - Software Engineer',
      description: 'Assist engineering teams.',
      clientName: 'Startup Hub',
      source: 'JobBoardC',
    },
  ];
}
