import { mockServices } from "./mock";
import { apiServices } from "./api";
import type { Services } from "./interfaces";

export const DATA_MODE = (process.env.NEXT_PUBLIC_DATA_MODE ?? "mock") as "mock" | "api";
export const services: Services = DATA_MODE === "api" ? apiServices : mockServices;
export type { Services } from "./interfaces";
