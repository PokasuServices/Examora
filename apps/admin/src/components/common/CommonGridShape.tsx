import { BASE_PATH } from "@/lib/base-path";
/** TMS `common/CommonGridShape.vue` — decorative grid lines in opposite corners of the auth panel. */
export function CommonGridShape() {
  return (
    <div aria-hidden="true">
      <div className="absolute right-0 top-0 -z-1 w-full max-w-[250px] xl:max-w-[450px]">
        <img src={`${BASE_PATH}/images/shape/grid-01.svg`} alt="" />
      </div>
      <div className="absolute bottom-0 left-0 -z-1 w-full max-w-[250px] rotate-180 xl:max-w-[450px]">
        <img src={`${BASE_PATH}/images/shape/grid-01.svg`} alt="" />
      </div>
    </div>
  );
}
