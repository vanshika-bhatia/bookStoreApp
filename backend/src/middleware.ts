import { NextRequest, NextResponse } from 'next/server';
import { applyCorsHeaders, corsPreflight } from '@/lib/cors';

//preflight-->we send an optional request to backend from frontend to chck weather cors origion is allowing or not 

export function middleware(request: NextRequest) {
  if (request.method === 'OPTIONS') {
    return corsPreflight(request);
  }

  return applyCorsHeaders(NextResponse.next(), request);
}

export const config = {
  matcher: ['/api/:path*'],     //This tells Next.js to execute this middleware for API routes under /api/
  //eg-->/api/books
};
