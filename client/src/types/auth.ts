export interface User {
  id: number;
  email: string;
  name: string;
}

export interface AuthResult {
  token: string;
  user: User;
}
