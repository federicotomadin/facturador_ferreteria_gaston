export type UserRole = 'ADMIN' | 'EMPLOYEE'

export interface AuthUser {
  id: number
  email: string
  name: string
  role: UserRole
}

export interface LoginResponse {
  accessToken: string
  user: AuthUser
}