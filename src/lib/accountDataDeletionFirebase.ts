import type { User } from 'firebase/auth';
import { collection, deleteDoc, doc, getDocs, query, where } from 'firebase/firestore';
import { db } from './firebase.ts';
import { leaveBuddySquad } from './buddySquadStore.ts';
import { deleteDriveFile, listDriveAppRootFolderIds } from './googleDriveStorage.ts';
import {
  clearAppLocalStorage,
  deleteAllUserData,
  type AccountDataDeletionReport,
} from './accountDataDeletion.ts';

const LEGACY_APP_DATA_DOCS = ['profile', 'goal', 'consent', 'smartwatch'] as const;
const LEGACY_OWNED_COLLECTIONS = ['plans', 'dailyGoals'] as const;

async function deleteFirestoreUserDocuments(uid: string): Promise<number> {
  let removed = 0;

  for (const name of LEGACY_OWNED_COLLECTIONS) {
    const snap = await getDocs(query(collection(db, 'users', uid, name), where('uid', '==', uid)));
    for (const d of snap.docs) {
      await deleteDoc(d.ref);
      removed += 1;
    }
  }

  for (const name of LEGACY_APP_DATA_DOCS) {
    await deleteDoc(doc(db, 'users', uid, 'appData', name));
  }

  // Root document (reminder settings) goes last.
  await deleteDoc(doc(db, 'users', uid));
  removed += 1;
  return removed;
}

export async function deleteAllUserDataInBrowser(options: {
  firebaseUser: User | null;
  driveAccessToken: string | null;
  knownDriveRootFolderId?: string | null;
}): Promise<AccountDataDeletionReport> {
  const { firebaseUser } = options;
  return deleteAllUserData({
    driveAccessToken: options.driveAccessToken,
    knownDriveRootFolderId: options.knownDriveRootFolderId ?? null,
    listDriveRootFolderIds: listDriveAppRootFolderIds,
    deleteDriveFile,
    firestore: firebaseUser
      ? {
          listSquadMembershipIds: async () => {
            const snap = await getDocs(
              query(
                collection(db, 'users', firebaseUser.uid, 'squadMemberships'),
                where('uid', '==', firebaseUser.uid)
              )
            );
            return snap.docs.map((d) => d.id);
          },
          leaveSquad: (squadId) => leaveBuddySquad(firebaseUser, squadId),
          deleteUserDocuments: () => deleteFirestoreUserDocuments(firebaseUser.uid),
        }
      : null,
    clearDeviceData: () => (typeof window === 'undefined' ? 0 : clearAppLocalStorage(window.localStorage)),
  });
}
