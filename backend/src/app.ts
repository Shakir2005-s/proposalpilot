import express from 'express';
import cors from 'cors';
import notFound from './middleware/notFound';
import errorHandler from './middleware/errorHandler';
import jobsRouter from './routes/jobs';
import jobAnalysisRouter from './routes/analysis';
import usersRouter from './routes/users';
import profileRouter from './routes/profile';

const app = express();

app.use(cors());
app.use(express.json());

app.get('/health', (_req, res) => res.json({ status: 'ok' }));

app.use('/jobs', jobsRouter);
app.use('/jobs', jobAnalysisRouter);
app.use('/users', usersRouter);
app.use('/profile', profileRouter);

app.use(notFound);

// Express invokes error middleware only after regular middleware.
app.use(errorHandler as any);

export default app;
