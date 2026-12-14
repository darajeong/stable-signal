import type { Services } from "../interfaces";

/**
 * 실제 백엔드 연결용 구현체 자리.
 * 각 메서드는 /api/* (Next.js Route Handler → LangGraph 서버 / OpenDART / 사람인·잡코리아 API)로 위임한다.
 * 민감한 API 키는 서버(Route Handler)에서만 사용하고 프런트엔드에 포함하지 않는다.
 */
const notConnected = (name: string) => async () => {
  throw new Error(`[api mode] ${name} 엔드포인트가 아직 연결되지 않았습니다. docs/BACKEND_GUIDE.md 참고`);
};

export const apiServices: Services = {
  jobs: { searchJobs: notConnected("GET /api/jobs"), getJob: notConnected("GET /api/jobs/:id"), analyzeJob: notConnected("POST /api/jobs/analyze"), compareVersions: notConnected("GET /api/jobs/diff") },
  career: { match: notConnected("POST /api/career/match") },
  companies: { listCompanies: notConnected("GET /api/companies"), getCompany: notConnected("GET /api/companies/:id"), getFinancials: notConnected("GET /api/companies/:id/financials") },
  dart: { listDisclosures: notConnected("GET /api/dart/list"), getDisclosure: notConnected("GET /api/dart/:id") },
  interview: { listQuestions: notConnected("GET /api/interview/questions") },
};
