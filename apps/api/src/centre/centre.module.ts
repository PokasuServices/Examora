import { Module } from "@nestjs/common";
import { AuditModule } from "../audit/audit.module";
import { GuardiansModule } from "../guardians/guardians.module";
import { MentorDeskModule } from "../mentor-desk/mentor-desk.module";
import { NotificationModule } from "../notifications/notification.module";
import { UsersModule } from "../users/users.module";
import { AdmissionsService } from "./admissions.service";
import {
  AdmissionsController,
  CentreController,
  LeaveReviewController,
  MyLeaveController,
  NoticesController,
  PublicAdmissionsController,
} from "./centre.controller";
import { CentreContext } from "./centre-context";
import { LeaveService } from "./leave.service";
import { NoticesService } from "./notices.service";
import { TimetableService } from "./timetable.service";

/** Coordinator tools (licensing phase 4, ADR-0027). */
@Module({
  imports: [AuditModule, GuardiansModule, MentorDeskModule, NotificationModule, UsersModule],
  controllers: [
    CentreController,
    AdmissionsController,
    PublicAdmissionsController,
    MyLeaveController,
    LeaveReviewController,
    NoticesController,
  ],
  providers: [CentreContext, AdmissionsService, LeaveService, NoticesService, TimetableService],
  exports: [CentreContext, LeaveService],
})
export class CentreModule {}
