import forecast from '../../data/chiikawa_weekly_prediction.json';

export const prerender = true;

// The open dashboard polls this endpoint for the position and update time.
export function GET() {
	const { updatedAt, updatedAtIso, aircraft } = forecast;
	return Response.json({
		updatedAt,
		updatedAtIso,
		aircraft: { reg: aircraft.reg, currentLocation: aircraft.currentLocation },
	});
}
