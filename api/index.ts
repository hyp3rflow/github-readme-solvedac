import type { VercelRequest, VercelResponse } from '@vercel/node';
import CardBuilder from '../src/card/index.js';
import { fetchUserInformation, SolvedAcError } from '../src/fetch/index.js';

export default async (request: VercelRequest, response: VercelResponse) => {
  const { handle } = request.query;
  if (
    typeof handle !== 'string' ||
    !handle.trim() ||
    handle.length > 64 ||
    handle === '.' ||
    handle === '..'
  ) {
    return response.status(400).send('Invalid handle');
  }

  try {
    const data = await fetchUserInformation(handle);
    const card = new CardBuilder({ data }).render();
    response.setHeader('Content-Type', 'image/svg+xml');
    response.setHeader('Cache-Control', 'max-age=0, s-maxage=10');
    return response.send(card);
  } catch (error) {
    if (error instanceof SolvedAcError) {
      if (error.retryAfter) response.setHeader('Retry-After', error.retryAfter);
      return response.status(error.status).send(error.message);
    }
    return response.status(502).send('Failed to load solved.ac profile');
  }
};
