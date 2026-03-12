import axios from "axios";

const http = axios.create({
  baseURL: "/api",
  timeout: 90000, // AI 接口较慢，给 90s
});

export default http;
