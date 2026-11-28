/**
 * Built-in help articles for a fictional company. Larkspur Robotics and its
 * Glide robot vacuum do not exist; the content is sample data for the demo.
 * Paragraphs are separated by blank lines.
 */
export interface SeedArticle {
  slug: string;
  title: string;
  body: string;
}

export const seedArticles: SeedArticle[] = [
  {
    slug: "set-up-your-glide",
    title: "Set up your Glide robot vacuum",
    body: `Place the charging dock on a hard, level floor against a wall, with at least 50 cm of clear space on each side and 1.5 m in front.

Put the Glide on the dock and let it charge until the light ring turns solid white. A full first charge takes about 4 hours.

Install the Larkspur Home app, choose Add a robot, and follow the steps. The first cleaning run maps your home and takes longer than later runs.`,
  },
  {
    slug: "connect-to-wifi",
    title: "Connect the Glide to Wi-Fi",
    body: `The Glide connects to 2.4 GHz Wi-Fi networks only. It cannot join 5 GHz networks or networks that need a sign-in page, such as hotel Wi-Fi.

To connect, hold the Home button for 5 seconds until the light ring blinks blue, then choose your network in the Larkspur Home app.

If the robot will not connect, move the dock closer to your router, restart the router, and try again. The light ring blinks orange when the Wi-Fi password is wrong.`,
  },
  {
    slug: "schedule-cleaning",
    title: "Schedule cleaning runs",
    body: `Open the Larkspur Home app and choose Schedule. You can set up to two cleaning runs per day, with different rooms for each run.

Quiet mode lowers suction and noise. It is a good choice for runs while you are at home, but it picks up less from carpets.

Scheduled runs are skipped when the battery is below 30 percent. The robot starts the run once it has recharged.`,
  },
  {
    slug: "battery-and-charging",
    title: "Battery life and charging",
    body: `A full charge lasts up to 150 minutes in standard mode and up to 90 minutes in max mode. The robot returns to the dock by itself when the battery reaches 15 percent.

Charging from empty takes about 4 hours. Leaving the robot on the dock between runs does not harm the battery.

The battery is covered for 12 months. If runtime drops below 60 minutes within that period, contact support for a free replacement.`,
  },
  {
    slug: "error-codes",
    title: "What the error codes mean",
    body: `E1 means a wheel is stuck. Turn the robot over and remove anything wrapped around the wheels.

E2 means the main brush is jammed. Remove the brush cover, pull out the brush, and clear hair and threads from both ends.

E4 means the dustbin is missing or not clicked in. Push the dustbin in until you hear a click.

E7 means the cliff sensors are dirty. Wipe the four sensors on the underside with a dry cloth.

If an error returns after these steps, contact support and tell us the code.`,
  },
  {
    slug: "maintenance",
    title: "Clean and maintain your Glide",
    body: `Empty the dustbin after every run. Rinse the filter with cold water once a week and let it dry for 24 hours before putting it back. Never use the robot with a wet filter.

Replace the filter every 3 months and the side brush every 6 months. The main brush lasts about 12 months.

Replacement parts are sold in the Larkspur Home app under Shop.`,
  },
  {
    slug: "shipping",
    title: "Shipping and delivery",
    body: `Orders ship within 2 business days. Standard delivery takes 3 to 5 business days and is free on orders over 50 dollars. Express delivery takes 1 to 2 business days and costs 15 dollars.

You get a tracking link by email when the order ships. We currently deliver to Canada and the United States only.`,
  },
  {
    slug: "returns-and-refunds",
    title: "Returns and refunds",
    body: `You can return a Glide within 30 days of delivery for a full refund, as long as it comes back in its original packaging with all accessories.

Start a return in the Larkspur Home app under Orders. We email a prepaid shipping label, and return shipping is free.

Refunds go back to the original payment method within 5 to 7 business days after we receive the robot. Replacement parts can be returned only if unopened.`,
  },
  {
    slug: "warranty",
    title: "Warranty",
    body: `Every Glide has a 2-year limited warranty that covers defects in materials and workmanship. The battery is covered for 12 months.

The warranty does not cover damage from liquids, drops, or use with a wet filter, or normal wear of brushes and filters.

To make a warranty claim, contact support with your order number and a short description of the problem.`,
  },
  {
    slug: "contact-support",
    title: "Contact the support team",
    body: `The support team is available Monday to Friday, 8 am to 6 pm Mountain Time. Chat is the fastest way to reach us.

Outside those hours, leave a message in chat and a team member replies on the next business day.

Have your order number ready. It starts with LR and is in your order confirmation email.`,
  },
];
