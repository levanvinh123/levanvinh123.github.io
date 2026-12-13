#include <Servo.h>
Servo esc;

const int X_PIN = A0, SW_PIN = 2;
const int THRESHOLD = 520, MAX_TRAVEL = 503;
const int ESC_STOP = 1000, ESC_MIN = 1050, ESC_MAX = 2000;
const float POWER = 1.75;

int rawX, pulse;

void setup() {
  Serial.begin(9600);
  esc.attach(9);
  esc.writeMicroseconds(ESC_STOP);
  pinMode(SW_PIN, INPUT_PULLUP);
  Serial.println("X_raw | Joy% | Exp% | Pulse | Status | Button");
}

void loop() {
  if (digitalRead(SW_PIN) == LOW) {
    esc.writeMicroseconds(ESC_STOP);
    Serial.println("!!! STOP !!!");
    delay(500);
    return;
  }

  rawX = analogRead(X_PIN);
  float joy = 0, exp = 0;
  
  if (rawX > THRESHOLD) {
    joy = ((float)(rawX - THRESHOLD) / MAX_TRAVEL) * 100.0;
    if (joy > 100) joy = 100;
    exp = pow(joy / 100.0, POWER) * 100.0;
    pulse = ESC_MIN + (int)(exp / 100.0 * (ESC_MAX - ESC_MIN));
    pulse = constrain(pulse, ESC_MIN, ESC_MAX);
  } else {
    pulse = ESC_STOP;
  }

  esc.writeMicroseconds(pulse);

  // Print
  Serial.print(rawX); Serial.print("  |  ");
  Serial.print(joy, 1); Serial.print("%  |  ");
  Serial.print(exp, 1); Serial.print("%  |  ");
  Serial.print(pulse); Serial.print("us  |  ");
  Serial.print(pulse == ESC_STOP ? "STOP" : 
               pulse < 1100 ? "V.SLOW" :
               pulse < 1200 ? "SLOW" :
               pulse < 1400 ? "MED" :
               pulse < 1700 ? "FAST" : "MAX");
  Serial.print("  |  ");
  Serial.println(digitalRead(SW_PIN) == LOW ? "PRESSED" : "RELEASED");
}