import { Controller, Get } from "@nestjs/common";
import type { RequestUser } from "../auth/types/request-user";
import { CurrentUser } from "../common/decorators/current-user.decorator";
// NOTE: HomeService is constructor-injected — must stay a VALUE import, see TD-011.
import { HomeService } from "./home.service";

/**
 * The signed-in person's "Needs your attention" items for their home page
 * (1.1 dashboards). Open to everyone signed in: what comes back depends on
 * their permissions and the modules their client is licensed for.
 */
@Controller("me/attention")
export class HomeController {
  constructor(private readonly home: HomeService) {}

  @Get()
  attention(@CurrentUser() user: RequestUser) {
    return this.home.attention(user);
  }
}
