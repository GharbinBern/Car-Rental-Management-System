import { useTitle } from '../utils/hooks'

const CODE = 'https://github.com/GharbinBern/Car-Rental-Management-System'

export default function About() {
  useTitle('About this project')
  return (
    <>
      <section className="bg-pale">
        <div className="wrap pb-7 pt-6 lg:pt-[34px]"><h1 className="text-navy">About this project</h1></div>
      </section>
      <div className="wrap pb-14 pt-8">
        <div className="max-w-[38em] text-[19px] leading-normal [&>h2]:mb-2 [&>h2]:mt-9">
          <p>
            I built Prestige Drive to show how a car rental company could run its desk. You can see which cars are on the
            road, when they come back, who has booked them, and which are in the workshop.
          </p>
          <h2>How it stops double booking</h2>
          <p>
            Two people can ask for the same car at the same moment. So the server does not trust the list on the screen.
            When you confirm, it locks that one car in the database, checks its rentals and workshop visits again, and only
            then saves the booking. A second request for the same car waits. If the dates are taken, it is refused with the
            reason. Requests for other cars do not wait. One of the tests sends twelve requests at once and checks that exactly one is
            accepted.
          </p>
          <h2>The data is made up</h2>
          <p>The company, customers, bookings and prices are not real. The dates move forward every day, so the demo always looks current.</p>
          <h2>The tools</h2>
          <p>
            The website uses React, Vite and Tailwind CSS. The server is written in Python with FastAPI, and the data is in
            a MySQL-compatible database. The cars are drawn as five simple shapes. A filled car is in the garage, an outlined
            car is on the road, and a striped car is in the workshop.
          </p>
          <p className="mt-9"><a href={CODE} className="btn btn-main">See the code on GitHub</a></p>
        </div>
      </div>
    </>
  )
}
