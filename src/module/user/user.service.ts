/** @format */
import type { Result } from "@shared/types.ts";
import { Transactional } from "@db/transaction.ts";
import {
 findUserById,
 updateUser,
 type PublicUser,
 type UpdateUserInput,
} from "./helper.ts";

interface UserProfile {
 user: PublicUser;
 medplum: {
  connected: boolean;
 };
}

export class UserService {
 static profile = async (userId: string): Promise<Result<UserProfile>> => {
  const [user, err] = await findUserById(userId);
  if (err || !user) return [null, err];
  const connected = Boolean(
   user.medplum.patientId || user.medplum.practitionerId,
  );
  return [
   {
    user,
    medplum: { connected },
   },
   null,
  ];
 };

 @Transactional()
 static async update(
  userId: string,
  input: UpdateUserInput,
 ): Promise<Result<UserProfile>> {
  const [, err] = await updateUser(userId, input);
  if (err) return [null, err];
  return await this.profile(userId);
 }
}

