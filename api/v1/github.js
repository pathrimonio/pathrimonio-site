import { handleGithubRequest } from '../_lib/github/handler.js';

// Firma web (Request → Response) y no (req, res): los ayudantes de Vercel entregan el cuerpo ya interpretado
// en req.body y la firma de GitHub se calcula sobre los bytes originales.
export const GET = (request) => handleGithubRequest(request);
export const POST = (request) => handleGithubRequest(request);
