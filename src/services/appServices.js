import { FirebaseClient } from '../data/firebaseClient.js';
import { FirestorePlanRepository, FirestoreRecordRepository } from '../data/repositories.js';
import { AuthService } from './authService.js';
import { CommandInvoker } from './commands.js';
import { NotificationCenter, PlanStore } from './observable.js';
import { StudyPlanService } from './studyPlanService.js';

/** 앱에서 쓰는 객체들을 한 번 조립한다 (Firebase 연결은 Singleton 에서 가져옴) */
export function createAppServices() {
  const { auth, db } = FirebaseClient.getInstance();
  const store = new PlanStore();
  const notifications = new NotificationCenter();
  const planService = new StudyPlanService({
    planRepository: new FirestorePlanRepository(db),
    recordRepository: new FirestoreRecordRepository(db),
    store,
  });
  return {
    authService: new AuthService(auth),
    store,
    notifications,
    planService,
    invoker: new CommandInvoker(notifications),
  };
}
