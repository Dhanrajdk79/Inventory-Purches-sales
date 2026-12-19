
import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';

interface AuthenticatedUser {
  id: number;
  name: string;
  email: string;
  role: string;
  mustChangePassword: boolean;
}

@Injectable()
export class PasswordChangeGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();

    const user = request.user as AuthenticatedUser;

    if (user?.mustChangePassword) {
      const allowedPaths = [
        '/auth/profile',
        '/auth/change-password',
      ];

      if (!allowedPaths.includes(request.route?.path)) {
        throw new ForbiddenException(
          'You must change your temporary password before accessing the application.',
        );
      }
    }

    return true;
  }
}
